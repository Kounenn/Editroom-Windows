import { spawn } from 'node:child_process';
import http from 'node:http';
import readline from 'node:readline';
import { DEFAULT_MCP_PORT, handleHandshakeMessage } from './mcpServer';

function postToGui(port: number, payload: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: '/mcp',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: 120000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode ?? 200, body: Buffer.concat(chunks).toString('utf8') }));
      }
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function ensureGuiRunning(port: number): Promise<void> {
  try {
    await postToGui(port, JSON.stringify({ jsonrpc: '2.0', id: 'ping', method: 'ping' }));
    return;
  } catch {
    // Launch Editroom GUI in background without ELECTRON_RUN_AS_NODE or --mcp
    const cleanEnv = { ...process.env };
    delete cleanEnv.ELECTRON_RUN_AS_NODE;
    const isPackagedExe = !process.execPath.toLowerCase().endsWith('electron.exe');
    const guiArgs = isPackagedExe ? [] : [process.argv[1]].filter((a) => Boolean(a) && !a.includes('mcpBridge'));
    const child = spawn(process.execPath, guiArgs, {
      detached: true,
      stdio: 'ignore',
      env: cleanEnv,
    });
    child.unref();

    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 250));
      try {
        await postToGui(port, JSON.stringify({ jsonrpc: '2.0', id: 'ping', method: 'ping' }));
        return;
      } catch {
        // retry
      }
    }
  }
}

export function runMcpStdioBridge(port = DEFAULT_MCP_PORT): void {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('close', () => process.exit(0));

  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg: Record<string, any>;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n');
      return;
    }

    if (msg.method === 'notifications/initialized') {
      return;
    }

    // Answer lightweight discovery calls locally without forcing GUI launch
    if (msg.method !== 'tools/call') {
      const quick = handleHandshakeMessage(msg);
      if (quick) {
        process.stdout.write(JSON.stringify(quick) + '\n');
        return;
      }
    }

    try {
      await ensureGuiRunning(port);
      const { body } = await postToGui(port, JSON.stringify(msg));
      if (body.trim()) {
        process.stdout.write(body.trim() + '\n');
      }
    } catch (err: any) {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: msg.id ?? null,
          error: { code: -32000, message: err?.message || 'Failed to reach Editroom GUI' },
        }) + '\n'
      );
    }
  });
}

if (require.main === module) {
  runMcpStdioBridge(DEFAULT_MCP_PORT);
}
