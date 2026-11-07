#!/usr/bin/env python3
"""Persistent, loopback-only server for the local prototype. No dependencies."""
import argparse
import functools
import hashlib
import http.server
import json
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
import webbrowser

ROOT = Path(__file__).resolve().parent
HOST, PORT = '127.0.0.1', 4180
URL = 'http://%s:%s/' % (HOST, PORT)
IDENTITY = hashlib.sha256(str(ROOT).encode()).hexdigest()[:16]
CACHE = Path.home() / 'Library' / 'Caches' / 'little-elsewhere' / IDENTITY
PID_FILE = CACHE / 'server.pid'
LOG_FILE = CACHE / 'server.log'


def health():
    try:
        with urllib.request.urlopen(URL + '__health', timeout=1) as response:
            value = json.load(response)
        return value if value.get('app') == 'little-elsewhere' and value.get('identity') == IDENTITY else None
    except (OSError, ValueError, urllib.error.URLError):
        return None


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/__health':
            data = json.dumps({'app': 'little-elsewhere', 'identity': IDENTITY, 'pid': os.getpid()}).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        super().do_GET()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


class Server(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def run():
    CACHE.mkdir(parents=True, exist_ok=True)
    server = Server((HOST, PORT), functools.partial(Handler, directory=str(ROOT)))
    PID_FILE.write_text(str(os.getpid()))
    try:
        server.serve_forever()
    finally:
        server.server_close()
        if PID_FILE.exists() and PID_FILE.read_text().strip() == str(os.getpid()):
            PID_FILE.unlink()


def start(open_browser=False):
    if not health():
        # Never terminate an unrelated service that happens to own our port.
        with socket.socket() as probe:
            if probe.connect_ex((HOST, PORT)) == 0:
                raise RuntimeError('端口 4173 被其他服务占用；没有关闭它。请先释放该端口。')
        CACHE.mkdir(parents=True, exist_ok=True)
        with LOG_FILE.open('ab') as log:
            child = subprocess.Popen(
                [sys.executable, str(Path(__file__).resolve()), 'run'],
                cwd=str(ROOT), stdin=subprocess.DEVNULL, stdout=log, stderr=log,
                start_new_session=True, close_fds=True,
            )
        for _ in range(50):
            if health():
                break
            if child.poll() is not None:
                raise RuntimeError('服务启动失败，请查看日志：' + str(LOG_FILE))
            time.sleep(.1)
        else:
            raise RuntimeError('等待服务启动超时，请查看日志：' + str(LOG_FILE))
    print('原型已就绪：' + URL)
    print('服务在后台运行，关闭启动窗口不会停止它。')
    if open_browser:
        webbrowser.open(URL)


def stop():
    current = health()
    if not current:
        print('本原型服务未运行；未操作其他进程。')
        return
    os.kill(current['pid'], signal.SIGTERM)
    print('本原型服务已停止。')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['start', 'run', 'status', 'stop'], nargs='?', default='start')
    parser.add_argument('--open', action='store_true', dest='open_browser')
    args = parser.parse_args()
    try:
        if args.action == 'run':
            run()
        elif args.action == 'start':
            start(args.open_browser)
        elif args.action == 'stop':
            stop()
        else:
            running = health()
            print(('运行中：' + URL) if running else '未运行')
            return 0 if running else 1
    except (OSError, RuntimeError) as error:
        print('启动错误：' + str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
