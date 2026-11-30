import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.PORT ?? 4173);
const contentTypes = new Map([
    [".css", "text/css; charset=utf-8"],
    [".html", "text/html; charset=utf-8"],
    [".js", "text/javascript; charset=utf-8"],
]);

const server = createServer((request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
        response.writeHead(405, { Allow: "GET, HEAD" });
        response.end();
        return;
    }

    let requestPath;
    try {
        requestPath = decodeURIComponent(new URL(request.url ?? "/", "http://127.0.0.1").pathname);
    } catch {
        response.writeHead(400);
        response.end();
        return;
    }

    const relativePath = requestPath === "/" ? "about.html" : requestPath.replace(/^\/+/, "");
    const filePath = path.resolve(projectRoot, relativePath);
    const pathFromRoot = path.relative(projectRoot, filePath);
    if (pathFromRoot === ".." || pathFromRoot.startsWith(`..${path.sep}`) || path.isAbsolute(pathFromRoot)) {
        response.writeHead(403);
        response.end();
        return;
    }

    readFile(filePath).then((content) => {
        response.writeHead(200, {
            "Content-Length": content.length,
            "Content-Type": contentTypes.get(path.extname(filePath)) ?? "application/octet-stream",
            "X-Content-Type-Options": "nosniff",
        });
        response.end(request.method === "HEAD" ? undefined : content);
    }).catch((error) => {
        if (error.code === "ENOENT" || error.code === "EISDIR") {
            response.writeHead(404);
            response.end();
            return;
        }

        console.error(`Could not serve ${requestPath}:`, error);
        response.writeHead(500);
        response.end();
    });
});

server.listen(port, "127.0.0.1");
