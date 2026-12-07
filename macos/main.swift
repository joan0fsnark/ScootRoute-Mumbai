import AppKit
import Network
import WebKit

final class WebFiles {
    let listener: NWListener
    private let root: URL
    private let queue = DispatchQueue(label: "ScootRoute.web")

    init(root: URL) throws {
        self.root = root.standardizedFileURL
        let parameters = NWParameters.tcp
        parameters.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any)
        listener = try NWListener(using: parameters)
    }

    func start(onReady: @escaping (UInt16) -> Void, onError: @escaping (Error) -> Void) {
        listener.stateUpdateHandler = { [weak self] state in
            if case .ready = state, let port = self?.listener.port {
                DispatchQueue.main.async { onReady(port.rawValue) }
            }
            if case .failed(let error) = state {
                DispatchQueue.main.async { onError(error) }
            }
        }
        listener.newConnectionHandler = { [weak self] connection in
            guard let self else { connection.cancel(); return }
            connection.start(queue: self.queue)
            self.read(connection, request: Data())
        }
        listener.start(queue: queue)
    }

    private func read(_ connection: NWConnection, request: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 8192) { [weak self] bytes, _, complete, error in
            guard let self, let bytes, error == nil else { connection.cancel(); return }
            let request = request + bytes
            guard request.count <= 32768 else { connection.cancel(); return }
            if let text = String(data: request, encoding: .utf8), text.contains("\r\n\r\n") {
                self.respond(connection, request: text)
            } else if complete {
                connection.cancel()
            } else {
                self.read(connection, request: request)
            }
        }
    }

    private func respond(_ connection: NWConnection, request: String) {
        let line = request.prefix { !$0.isNewline }.split(separator: " ")
        guard line.count == 3, line[0] == "GET",
              let path = line[1].split(separator: "?", maxSplits: 1).first?.removingPercentEncoding,
              path.hasPrefix("/") else {
            send(connection, status: "400 Bad Request", type: "text/plain", body: Data())
            return
        }
        let relative = path == "/" ? "index.html" : String(path.dropFirst())
        let file = root.appendingPathComponent(relative).standardizedFileURL.resolvingSymlinksInPath()
        guard file.path.hasPrefix(root.resolvingSymlinksInPath().path + "/"),
              let bytes = try? Data(contentsOf: file) else {
            send(connection, status: "404 Not Found", type: "text/plain", body: Data())
            return
        }
        let types = [
            "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8",
            "css": "text/css; charset=utf-8", "ico": "image/x-icon", "png": "image/png",
            "ttf": "font/ttf", "json": "application/json"
        ]
        send(connection, status: "200 OK", type: types[file.pathExtension] ?? "application/octet-stream", body: bytes)
    }

    private func send(_ connection: NWConnection, status: String, type: String, body: Data) {
        let headers = "HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\nContent-Length: \(body.count)\r\nConnection: close\r\nX-Content-Type-Options: nosniff\r\n\r\n"
        connection.send(content: Data(headers.utf8) + body, completion: .contentProcessed { _ in
            connection.cancel()
        })
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    private var server: WebFiles?
    private var window: NSWindow?
    private var port: UInt16?

    func applicationDidFinishLaunching(_ notification: Notification) {
        do {
            guard let resources = Bundle.main.resourceURL else { return }
            let files = try WebFiles(root: resources.appendingPathComponent("web"))
            server = files
            files.start(onReady: { [weak self] port in self?.show(port: port) },
                        onError: { [weak self] error in self?.showError(error) })
        } catch { showError(error) }
    }

    private func show(port: UInt16) {
        self.port = port
        let web = WKWebView()
        web.navigationDelegate = self
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1200, height: 780),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable],
                              backing: .buffered, defer: false)
        window.title = "ScootRoute"
        window.minSize = NSSize(width: 390, height: 440)
        window.contentView = web
        self.window = window
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        if let url = URL(string: "http://127.0.0.1:\(port)/") {
            web.load(URLRequest(url: url))
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if url.host == "127.0.0.1", url.port == Int(port ?? 0) {
            decisionHandler(.allow)
        } else {
            if action.navigationType == .linkActivated, url.scheme == "https" {
                NSWorkspace.shared.open(url)
            }
            decisionHandler(.cancel)
        }
    }

    private func showError(_ error: Error) {
        let alert = NSAlert(error: error)
        alert.runModal()
        NSApp.terminate(nil)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
