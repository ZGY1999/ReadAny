use std::collections::HashMap;
use std::process::Stdio;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, Command};
use tokio::sync::Mutex;
use uuid::Uuid;

pub struct MCPProcessManager {
    processes: Arc<Mutex<HashMap<String, MCPProcess>>>,
}

struct MCPProcess {
    child: Child,
    stdin: Option<ChildStdin>,
}

impl MCPProcessManager {
    pub fn new() -> Self {
        Self {
            processes: Arc::new(Mutex::new(HashMap::new())),
        }
    }
}

#[tauri::command]
pub async fn mcp_spawn_process(
    app: AppHandle,
    command: String,
    args: Vec<String>,
    cwd: Option<String>,
    env: Option<HashMap<String, String>>,
    manager: State<'_, MCPProcessManager>,
) -> Result<String, String> {
    let process_id = Uuid::new_v4().to_string();
    let processes = manager.processes.clone();

    let mut cmd = Command::new(&command);
    cmd.args(&args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    #[cfg(windows)]
    cmd.creation_flags(0x08000000);

    if let Some(cwd) = cwd {
        cmd.current_dir(cwd);
    }

    if let Some(env) = env {
        for (key, value) in env {
            cmd.env(key, value);
        }
    }

    let mut child = cmd.spawn().map_err(|e| format!("Failed to spawn process: {}", e))?;

    let stdin = child.stdin.take();
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();

    // Spawn task to read stdout
    if let Some(stdout) = stdout {
        let app = app.clone();
        let pid = process_id.clone();
        tokio::spawn(async move {
            let reader = BufReader::new(stdout);
            let mut lines = reader.lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let _ = app.emit(&format!("mcp-process-{}-stdout", pid), line);
            }
        });
    }

    // Spawn task to read stderr
    if let Some(stderr) = stderr {
        let app = app.clone();
        let pid = process_id.clone();
        tokio::spawn(async move {
            let reader = BufReader::new(stderr);
            let mut lines = reader.lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let _ = app.emit(&format!("mcp-process-{}-stderr", pid), line);
            }
        });
    }

    // Monitor process exit by polling the child's try_wait
    let app_exit = app.clone();
    let pid_exit = process_id.clone();
    let processes_exit = processes.clone();
    tokio::spawn(async move {
        loop {
            tokio::time::sleep(tokio::time::Duration::from_millis(500)).await;

            let mut procs = processes_exit.lock().await;
            if let Some(proc_entry) = procs.get_mut(&pid_exit) {
                match proc_entry.child.try_wait() {
                    Ok(Some(status)) => {
                        let code = status.code().unwrap_or(-1);
                        drop(procs);
                        let _ = app_exit.emit(&format!("mcp-process-{}-exit", pid_exit), code);
                        return;
                    }
                    Ok(None) => { /* still running */ }
                    Err(_) => {
                        drop(procs);
                        let _ = app_exit.emit(&format!("mcp-process-{}-exit", pid_exit), -1);
                        return;
                    }
                }
            } else {
                // Process was removed (killed externally)
                drop(procs);
                let _ = app_exit.emit(&format!("mcp-process-{}-exit", pid_exit), -1);
                return;
            }
        }
    });

    let process = MCPProcess { child, stdin };
    processes.lock().await.insert(process_id.clone(), process);

    Ok(process_id)
}

#[tauri::command]
pub async fn mcp_process_write(
    process_id: String,
    data: String,
    manager: State<'_, MCPProcessManager>,
) -> Result<(), String> {
    let mut processes = manager.processes.lock().await;

    let process = processes
        .get_mut(&process_id)
        .ok_or_else(|| format!("Process not found: {}", process_id))?;

    if let Some(stdin) = &mut process.stdin {
        stdin
            .write_all(data.as_bytes())
            .await
            .map_err(|e| format!("Write error: {}", e))?;
        stdin
            .flush()
            .await
            .map_err(|e| format!("Flush error: {}", e))?;
    }

    Ok(())
}

#[tauri::command]
pub async fn mcp_process_kill(
    process_id: String,
    manager: State<'_, MCPProcessManager>,
) -> Result<(), String> {
    let mut processes = manager.processes.lock().await;

    if let Some(mut process) = processes.remove(&process_id) {
        let _ = process.child.kill().await;
    }

    Ok(())
}
