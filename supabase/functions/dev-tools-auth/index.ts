const allowedOrigins = new Set([
    "https://jonathanropp.com",
    "https://www.jonathanropp.com",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]);

function corsHeaders(origin: string) {
    return {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Vary": "Origin",
    };
}

function jsonResponse(status: number, message: string, origin: string) {
    return new Response(JSON.stringify({ message }), {
        status,
        headers: {
            ...corsHeaders(origin),
            "Content-Type": "application/json",
        },
    });
}

async function passwordMatches(candidate: string, expected: string) {
    const encoder = new TextEncoder();
    const [candidateDigest, expectedDigest] = await Promise.all([
        crypto.subtle.digest("SHA-256", encoder.encode(candidate)),
        crypto.subtle.digest("SHA-256", encoder.encode(expected)),
    ]);
    const candidateBytes = new Uint8Array(candidateDigest);
    const expectedBytes = new Uint8Array(expectedDigest);
    let difference = 0;

    for (let index = 0; index < candidateBytes.length; index += 1) {
        difference |= candidateBytes[index] ^ expectedBytes[index];
    }

    return difference === 0;
}

Deno.serve(async (request) => {
    const origin = request.headers.get("Origin");
    if (!origin || !allowedOrigins.has(origin)) {
        return new Response(null, { status: 403 });
    }

    if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method !== "POST") {
        return jsonResponse(405, "Method not allowed.", origin);
    }

    const expectedPassword = Deno.env.get("DEV_TOOLS_PASSWORD");
    if (!expectedPassword || expectedPassword.length < 32) {
        console.error("DEV_TOOLS_PASSWORD must be configured with at least 32 characters.");
        return jsonResponse(503, "Sign-in is not configured.", origin);
    }

    const contentType = request.headers.get("Content-Type") ?? "";
    if (!contentType.toLowerCase().startsWith("application/json")) {
        return jsonResponse(415, "Expected a JSON request.", origin);
    }

    const requestBody = await request.text();
    if (new TextEncoder().encode(requestBody).length > 2048) {
        return jsonResponse(413, "Request is too large.", origin);
    }

    let payload: unknown;
    try {
        payload = JSON.parse(requestBody);
    } catch {
        return jsonResponse(400, "Invalid request.", origin);
    }

    if (
        typeof payload !== "object"
        || payload === null
        || !("password" in payload)
        || typeof payload.password !== "string"
        || payload.password.length === 0
        || payload.password.length > 256
    ) {
        return jsonResponse(400, "Invalid request.", origin);
    }

    if (!await passwordMatches(payload.password, expectedPassword)) {
        return jsonResponse(401, "Password not accepted.", origin);
    }

    return new Response(null, { status: 204, headers: corsHeaders(origin) });
});
