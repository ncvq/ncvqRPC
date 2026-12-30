use serde_json::{json, Value};
use std::{
    env,
    io::{self, Read, Write},
    net::Shutdown,
    os::unix::net::UnixStream,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::{self, Receiver},
        Arc, Mutex,
    },
    time::Duration,
};

const TIMEOUT: Duration = Duration::from_secs(5);
type Writer = Arc<Mutex<UnixStream>>;

fn write(mut stream: &UnixStream, op: u32, data: &Value) -> io::Result<()> {
    let body = serde_json::to_vec(data)?;
    stream.write_all(&op.to_le_bytes())?;
    stream.write_all(&(body.len() as u32).to_le_bytes())?;
    stream.write_all(&body)
}

fn read(mut stream: &UnixStream) -> io::Result<(u32, Value)> {
    let mut header = [0; 8];
    stream.read_exact(&mut header)?;
    let op = u32::from_le_bytes(header[..4].try_into().unwrap());
    let len = u32::from_le_bytes(header[4..].try_into().unwrap()) as usize;
    if len > 1024 * 1024 {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let mut body = vec![0; len];
    stream.read_exact(&mut body)?;
    Ok((op, serde_json::from_slice(&body)?))
}

pub struct Client {
    pub id: String,
    pub active: bool,
    socket: Writer,
    replies: Receiver<Value>,
    online: Arc<AtomicBool>,
    seq: u64,
}

impl Drop for Client {
    fn drop(&mut self) {
        let _ = self.socket.lock().unwrap().shutdown(Shutdown::Both);
    }
}

impl Client {
    pub fn connected(&self) -> bool {
        self.online.load(Ordering::Acquire)
    }

    pub fn connect(id: String) -> Result<Self, String> {
        if !(17..=20).contains(&id.len())
            || !id.bytes().all(|b| b.is_ascii_digit())
            || id.parse::<u64>().is_err()
        {
            return Err("Enter the public Discord Application ID in Settings.".into());
        }
        let root = env::var_os("XDG_RUNTIME_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(env::temp_dir);
        for dir in [
            root.clone(),
            root.join("app/com.discordapp.Discord"),
            env::temp_dir(),
        ] {
            for index in 0..10 {
                if let Ok(socket) = UnixStream::connect(dir.join(format!("discord-ipc-{index}"))) {
                    return Self::handshake(socket, id)
                        .map_err(|e| format!("Discord connection failed. {e}"));
                }
            }
        }
        Err("Open the Discord desktop app and try again.".into())
    }

    fn handshake(stream: UnixStream, id: String) -> io::Result<Self> {
        stream.set_write_timeout(Some(TIMEOUT))?;
        stream.set_read_timeout(Some(TIMEOUT))?;
        write(&stream, 0, &json!({"v":1,"client_id":id}))?;
        let (op, reply) = read(&stream)?;
        if op != 1 || reply["evt"] != "READY" {
            return Err(io::Error::other("Check your Application ID."));
        }
        stream.set_read_timeout(None)?;
        let socket = Arc::new(Mutex::new(stream.try_clone()?));
        let online = Arc::new(AtomicBool::new(true));
        let (sender, replies) = mpsc::sync_channel(1);
        let client = Self {
            id,
            active: false,
            socket: socket.clone(),
            replies,
            online: online.clone(),
            seq: 0,
        };
        // Discord can ping while the editor is idle.
        std::thread::spawn(move || {
            while let Ok((op, msg)) = read(&stream) {
                match op {
                    1 if !msg["nonce"].is_null() => {
                        if sender.try_send(msg).is_err() {
                            break;
                        }
                    }
                    2 => break,
                    3 if write(&socket.lock().unwrap(), 4, &msg).is_err() => break,
                    _ => (),
                }
            }
            online.store(false, Ordering::Release);
        });
        Ok(client)
    }

    pub fn set(&mut self, activity: Value) -> Result<(), String> {
        self.seq += 1;
        let nonce = self.seq.to_string();
        let msg = json!({"cmd":"SET_ACTIVITY","nonce":nonce,"args":{"pid":std::process::id(),"activity":activity}});
        let sent = write(&self.socket.lock().unwrap(), 1, &msg);
        if sent.is_ok() {
            if let Ok(reply) = self.replies.recv_timeout(TIMEOUT) {
                if reply["nonce"] == nonce {
                    if reply["evt"] == "ERROR" {
                        return Err(reply["data"]["message"]
                            .as_str()
                            .unwrap_or("Discord rejected the activity.")
                            .into());
                    }
                    if reply["cmd"] == "SET_ACTIVITY" {
                        self.active = !activity.is_null();
                        return Ok(());
                    }
                }
            }
        }
        self.online.store(false, Ordering::Release);
        let _ = self.socket.lock().unwrap().shutdown(Shutdown::Both);
        Err("Discord did not acknowledge the change. Apply again to reconnect.".into())
    }
}

#[test]
fn apply_reject_update_and_stop() {
    let (local, peer) = UnixStream::pair().unwrap();
    peer.set_read_timeout(Some(TIMEOUT)).unwrap();
    let server = std::thread::spawn(move || {
        assert_eq!(read(&peer).unwrap(), (0, json!({"client_id":"123","v":1})));
        write(&peer, 1, &json!({"evt":"READY"})).unwrap();
        write(&peer, 3, &json!({"ping":1})).unwrap();
        let mut ping = false;
        for name in ["First", "Rejected", "Updated", ""] {
            let (mut op, mut msg) = read(&peer).unwrap();
            if op == 4 {
                assert_eq!(msg, json!({"ping":1}));
                ping = true;
                (op, msg) = read(&peer).unwrap();
            }
            assert_eq!(op, 1);
            assert_eq!(msg["cmd"], "SET_ACTIVITY");
            if name.is_empty() {
                assert!(msg["args"]["activity"].is_null())
            } else {
                assert_eq!(msg["args"]["activity"]["name"], name)
            }
            if name == "Rejected" {
                msg["evt"] = json!("ERROR");
                msg["data"] = json!({"message":"Invalid"})
            }
            write(&peer, 1, &msg).unwrap();
        }
        assert!(ping);
    });
    let mut client = Client::handshake(local, "123".into()).unwrap();
    client.set(json!({"name":"First"})).unwrap();
    assert_eq!(
        client.set(json!({"name":"Rejected"})).unwrap_err(),
        "Invalid"
    );
    assert!(client.active);
    client.set(json!({"name":"Updated"})).unwrap();
    client.set(Value::Null).unwrap();
    assert!(!client.active);
    server.join().unwrap();
}
