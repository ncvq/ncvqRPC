use serde_json::{json, Value};
use std::{io, sync::Arc, time::Duration};
use tokio::{
    io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt, WriteHalf},
    sync::{mpsc, Mutex},
    task::JoinHandle,
    time::timeout,
};

#[cfg(windows)]
use tokio::net::windows::named_pipe::{ClientOptions, NamedPipeClient as Stream};
#[cfg(target_os = "linux")]
use tokio::net::UnixStream as Stream;

const TIMEOUT: Duration = Duration::from_secs(5);

#[cfg(target_os = "linux")]
async fn open() -> Option<Stream> {
    use std::{env, path::PathBuf};
    let root = env::var_os("XDG_RUNTIME_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(env::temp_dir);
    for dir in [
        root.clone(),
        root.join("app/com.discordapp.Discord"),
        env::temp_dir(),
    ] {
        for index in 0..10 {
            if let Ok(socket) = Stream::connect(dir.join(format!("discord-ipc-{index}"))).await {
                return Some(socket);
            }
        }
    }
    None
}

#[cfg(windows)]
async fn open() -> Option<Stream> {
    (0..10).find_map(|index| {
        ClientOptions::new()
            .open(format!(r"\\?\pipe\discord-ipc-{index}"))
            .ok()
    })
}

async fn write(stream: &mut (impl AsyncWrite + Unpin), op: u32, data: &Value) -> io::Result<()> {
    let body = serde_json::to_vec(data)?;
    stream.write_u32_le(op).await?;
    stream.write_u32_le(body.len() as u32).await?;
    stream.write_all(&body).await
}

async fn read(stream: &mut (impl AsyncRead + Unpin)) -> io::Result<(u32, Value)> {
    let op = stream.read_u32_le().await?;
    let len = stream.read_u32_le().await? as usize;
    if len > 1024 * 1024 {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let mut body = vec![0; len];
    stream.read_exact(&mut body).await?;
    Ok((op, serde_json::from_slice(&body)?))
}

pub struct Client {
    pub id: String,
    pub active: bool,
    writer: Arc<Mutex<WriteHalf<Stream>>>,
    replies: mpsc::Receiver<Value>,
    reader: JoinHandle<()>,
    seq: u64,
}

impl Drop for Client {
    fn drop(&mut self) {
        self.reader.abort();
    }
}

impl Client {
    pub fn connected(&self) -> bool {
        !self.reader.is_finished() && !self.replies.is_closed()
    }

    pub async fn connect(id: String) -> Result<Self, String> {
        if !(17..=20).contains(&id.len())
            || !id.bytes().all(|b| b.is_ascii_digit())
            || id.parse::<u64>().is_err()
        {
            return Err("Enter the public Discord Application ID in Settings.".into());
        }
        timeout(TIMEOUT, async {
            let stream = open()
                .await
                .ok_or("Open the Discord desktop app and try again.")?;
            Self::handshake(stream, id)
                .await
                .map_err(|e| format!("Discord connection failed. {e}"))
        })
        .await
        .map_err(|_| "Discord connection timed out.")?
    }

    async fn handshake(mut stream: Stream, id: String) -> io::Result<Self> {
        write(&mut stream, 0, &json!({"v":1,"client_id":id})).await?;
        let (op, reply) = read(&mut stream).await?;
        if op != 1 || reply["evt"] != "READY" {
            return Err(io::Error::other("Check your Application ID."));
        }
        let (mut input, output) = tokio::io::split(stream);
        let writer = Arc::new(Mutex::new(output));
        let pong = writer.clone();
        let (sender, replies) = mpsc::channel(1);
        // Keep servicing Discord pings even when the window is hidden.
        let reader = tokio::spawn(async move {
            while let Ok((op, msg)) = read(&mut input).await {
                match op {
                    1 if !msg["nonce"].is_null() => {
                        if sender.try_send(msg).is_err() {
                            break;
                        }
                    }
                    2 => break,
                    3 => {
                        let mut out = pong.lock().await;
                        if !matches!(
                            timeout(TIMEOUT, write(&mut *out, 4, &msg)).await,
                            Ok(Ok(()))
                        ) {
                            break;
                        }
                    }
                    _ => (),
                }
            }
        });
        Ok(Self {
            id,
            active: false,
            writer,
            replies,
            reader,
            seq: 0,
        })
    }

    pub async fn set(&mut self, activity: Value) -> Result<(), String> {
        self.seq += 1;
        let nonce = self.seq.to_string();
        let msg = json!({"cmd":"SET_ACTIVITY","nonce":nonce,"args":{"pid":std::process::id(),"activity":activity}});
        let exchange = async {
            write(&mut *self.writer.lock().await, 1, &msg).await.ok()?;
            self.replies.recv().await
        };
        if let Ok(Some(reply)) = timeout(TIMEOUT, exchange).await {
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
        self.replies.close();
        self.reader.abort();
        Err("Discord did not acknowledge the change. Apply again to reconnect.".into())
    }
}

#[tokio::test]
async fn apply_reject_update_and_stop() {
    #[cfg(target_os = "linux")]
    let (local, mut peer) = Stream::pair().unwrap();
    #[cfg(windows)]
    let (local, mut peer) = {
        use tokio::net::windows::named_pipe::ServerOptions;
        let name = format!(r"\\?\pipe\ncvqrpc-test-{}", std::process::id());
        let server = ServerOptions::new()
            .first_pipe_instance(true)
            .create(&name)
            .unwrap();
        let client = ClientOptions::new().open(&name).unwrap();
        server.connect().await.unwrap();
        (client, server)
    };
    let server = tokio::spawn(async move {
        assert_eq!(
            read(&mut peer).await.unwrap(),
            (0, json!({"client_id":"123","v":1}))
        );
        write(&mut peer, 1, &json!({"evt":"READY"})).await.unwrap();
        write(&mut peer, 3, &json!({"ping":1})).await.unwrap();
        let mut ping = false;
        for name in ["First", "Rejected", "Updated", ""] {
            let (mut op, mut msg) = read(&mut peer).await.unwrap();
            if op == 4 {
                assert_eq!(msg, json!({"ping":1}));
                ping = true;
                (op, msg) = read(&mut peer).await.unwrap();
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
            write(&mut peer, 1, &msg).await.unwrap();
        }
        assert!(ping);
        assert!(read(&mut peer).await.is_err());
    });
    let mut client = timeout(TIMEOUT, Client::handshake(local, "123".into()))
        .await
        .unwrap()
        .unwrap();
    client.set(json!({"name":"First"})).await.unwrap();
    assert_eq!(
        client.set(json!({"name":"Rejected"})).await.unwrap_err(),
        "Invalid"
    );
    assert!(client.active);
    client.set(json!({"name":"Updated"})).await.unwrap();
    client.set(Value::Null).await.unwrap();
    assert!(!client.active);
    drop(client);
    timeout(TIMEOUT, server).await.unwrap().unwrap();
}
