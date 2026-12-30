use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Draft {
    name: String,
    kind: u8,
    details: String,
    state: String,
    large: String,
    small: String,
    large_text: String,
    small_text: String,
    timer: String,
    seconds: i64,
    #[serde(default)]
    end_seconds: i64,
    #[serde(default)]
    party_id: String,
    buttons: [[String; 2]; 2],
    size: u32,
    capacity: u32,
}

fn https(value: &str) -> bool {
    url::Url::parse(value).is_ok_and(|u| {
        u.scheme() == "https" && u.has_host() && u.username().is_empty() && u.password().is_none()
    })
}

impl Draft {
    pub fn build(&self, now: i64) -> Result<Value, String> {
        if !matches!(self.kind, 0 | 2 | 3 | 5) || self.name.trim().is_empty() {
            return Err("Choose an activity type and enter a name.".into());
        }
        let mut a = json!({"type": self.kind});
        for (key, v) in [
            ("name", &self.name),
            ("details", &self.details),
            ("state", &self.state),
            ("large_text", &self.large_text),
            ("small_text", &self.small_text),
        ] {
            let v = v.trim();
            if v.is_empty() {
                continue;
            }
            if !(2..=128).contains(&v.chars().count()) {
                return Err(format!("{key} must have 2–128 characters."));
            }
            if key.ends_with("_text") {
                a["assets"][key] = json!(v)
            } else {
                a[key] = json!(v)
            }
        }
        for (key, v) in [("large", &self.large), ("small", &self.small)] {
            let v = v.trim();
            if v.is_empty() {
                if !a["assets"][format!("{key}_text")].is_null() {
                    return Err(format!("Add the {key} image before setting its tooltip."));
                }
                continue;
            }
            if v.len() > 512
                || !(https(v)
                    || v.bytes()
                        .all(|b| b.is_ascii_alphanumeric() || b"_-.".contains(&b)))
            {
                return Err(format!(
                    "Use an HTTPS URL or asset key for the {key} image."
                ));
            }
            a["assets"][format!("{key}_image")] = json!(v);
        }
        let mut links = vec![];
        for [label, url] in &self.buttons {
            let (label, url) = (label.trim(), url.trim());
            if label.is_empty() && url.is_empty() {
                continue;
            }
            if !(1..=32).contains(&label.chars().count()) || !https(url) || url.len() > 512 {
                return Err(
                    "Each button needs a label (1–32 characters) and an HTTPS link.".into(),
                );
            }
            links.push(json!({"label":label,"url":url}));
        }
        if !links.is_empty() {
            a["buttons"] = json!(links)
        }
        if self.size != 0 || self.capacity != 0 {
            if self.size == 0 || self.size > self.capacity || self.capacity > i32::MAX as u32 {
                return Err("Party size must be between 1 and capacity.".into());
            }
            a["party"] = json!({"size":[self.size,self.capacity]});
            if !self.party_id.trim().is_empty() {
                if self.party_id.len() > 128 {
                    return Err("Party ID is too long.".into());
                }
                a["party"]["id"] = json!(self.party_id.trim());
            }
        }
        match self.timer.as_str() {
            "off" => (),
            "elapsed" => a["timestamps"] = json!({"start":now}),
            "custom" if (1..=now).contains(&self.seconds) => {
                a["timestamps"] = json!({"start":self.seconds})
            }
            "range" if (1..=now).contains(&self.seconds) && self.end_seconds > now => {
                a["timestamps"] = json!({"start":self.seconds,"end":self.end_seconds})
            }
            "until" if self.end_seconds > now && self.end_seconds <= now + 31536000 => {
                a["timestamps"] = json!({"end":self.end_seconds})
            }
            "countdown" if (1..=31536000).contains(&self.seconds) => {
                a["timestamps"] = json!({"end":now+self.seconds})
            }
            _ => return Err("Choose a past start time or a countdown of up to one year.".into()),
        }
        Ok(a)
    }
}

#[test]
fn draft_fields_and_timers() {
    let mut draft: Draft = serde_json::from_value(json!({
        "name":" Midnight ","kind":0,"details":"Coding","state":"",
        "large":"https://example.org/a.png","small":"badge","largeText":"Logo","smallText":"",
        "timer":"elapsed","seconds":60,"buttons":[["Site","https://example.org"],["",""]],
        "size":1,"capacity":3
    }))
    .unwrap();
    let a = draft.build(100).unwrap();
    assert_eq!(
        a,
        json!({"name":"Midnight","type":0,"details":"Coding","assets":{"large_image":"https://example.org/a.png","small_image":"badge","large_text":"Logo"},"timestamps":{"start":100},"buttons":[{"label":"Site","url":"https://example.org"}],"party":{"size":[1,3]}})
    );
    for (mode, expected) in [
        ("off", Value::Null),
        ("countdown", json!({"end":160})),
        ("custom", json!({"start":60})),
    ] {
        draft.timer = mode.into();
        assert_eq!(draft.build(100).unwrap()["timestamps"], expected);
    }
    draft.timer = "range".into();
    draft.end_seconds = 201;
    draft.party_id = "group".into();
    let range = draft.build(100).unwrap();
    assert_eq!(range["party"]["id"], "group");
    assert_eq!(range["timestamps"], json!({"start":60,"end":201}));
    draft.seconds = 101;
    assert!(draft.build(100).is_err());
    draft.timer = "off".into();
    draft.size = 4;
    assert!(draft.build(100).is_err());
    draft.size = 1;
    draft.buttons[0][1] = "javascript:alert(1)".into();
    assert!(draft.build(100).is_err());
}
