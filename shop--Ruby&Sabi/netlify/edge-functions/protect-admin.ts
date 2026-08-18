declare const Netlify: {
    env: {
        get(name: string): string | undefined;
    };
};

const COOKIE_NAME = "ruby_sabi_admin_session";
const SESSION_SECONDS = 60 * 60 * 24;

function base64Url(bytes: Uint8Array): string {
    let binary = "";

    for (const byte of bytes) {
        binary += String.fromCharCode(byte);
    }

    return btoa(binary)
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
    const padded =
        value.replace(/-/g, "+").replace(/_/g, "/") +
        "===".slice((value.length + 3) % 4);

    const binary = atob(padded);

    return Uint8Array.from(
        binary,
        (character) => character.charCodeAt(0)
    );
}

async function createSignature(
    secret: string,
    message: string
): Promise<Uint8Array> {

    const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(secret),
        {
            name: "HMAC",
            hash: "SHA-256"
        },
        false,
        ["sign"]
    );

    const signature = await crypto.subtle.sign(
        "HMAC",
        key,
        new TextEncoder().encode(message)
    );

    return new Uint8Array(signature);
}

function getCookie(
    request: Request,
    name: string
): string | null {

    const cookieHeader =
        request.headers.get("cookie") || "";

    for (
        const cookie of cookieHeader.split(";")
    ) {

        const parts =
            cookie.trim().split("=");

        const key = parts.shift();

        if (key === name) {

            return decodeURIComponent(
                parts.join("=")
            );
        }
    }

    return null;
}

function compareBytes(
    first: Uint8Array,
    second: Uint8Array
): boolean {

    if (first.length !== second.length) {
        return false;
    }

    let difference = 0;

    for (let i = 0; i < first.length; i++) {
        difference |= first[i] ^ second[i];
    }

    return difference === 0;
}

async function isValidSession(
    request: Request,
    secret: string
): Promise<boolean> {

    const token =
        getCookie(
            request,
            COOKIE_NAME
        );

    if (!token) {
        return false;
    }

    const parts =
        token.split(".");

    if (parts.length !== 2) {
        return false;
    }

    const timestamp =
        Number(parts[0]);

    if (!Number.isFinite(timestamp)) {
        return false;
    }

    const age =
        Date.now() - timestamp;

    if (
        age < 0 ||
        age > SESSION_SECONDS * 1000
    ) {
        return false;
    }

    try {

        const expected =
            await createSignature(
                secret,
                String(timestamp)
            );

        const actual =
            fromBase64Url(parts[1]);

        return compareBytes(
            expected,
            actual
        );

    } catch {

        return false;
    }
}

function loginPage(
    mesaj: string = ""
): Response {

    const mesajHTML =
        mesaj
            ? `
                <div class="eroare">
                    ${mesaj}
                </div>
            `
            : "";

    const html = `
<!DOCTYPE html>
<html lang="ro">

<head>

<meta charset="UTF-8">

<meta
    name="viewport"
    content="width=device-width, initial-scale=1.0"
>

<title>
    Shop Ruby&Sabi - Administrare
</title>

<style>

* {
    box-sizing: border-box;
}

body {
    margin: 0;
    min-height: 100vh;

    display: flex;
    justify-content: center;
    align-items: center;

    padding: 20px;

    font-family: Arial, sans-serif;

    background:
        linear-gradient(
            135deg,
            #fff5f8,
            #ffe4ef
        );

    color: #333;
}

.cutie {
    width: 100%;
    max-width: 420px;

    background: white;

    padding: 35px 25px;

    border-radius: 20px;

    text-align: center;

    box-shadow:
        0 5px 25px #0002;
}

h1 {
    margin-top: 0;
    color: #9b174c;
}

h2 {
    margin-bottom: 10px;
}

p {
    color: #666;
}

input {
    width: 100%;

    padding: 14px;

    margin: 15px 0;

    border: 1px solid #ddd;

    border-radius: 10px;

    font-size: 17px;
}

button {
    width: 100%;

    border: none;

    border-radius: 30px;

    padding: 14px;

    background: #9b174c;

    color: white;

    font-size: 17px;

    font-weight: bold;

    cursor: pointer;
}

button:hover {
    background: #741039;
}

.eroare {
    color: #c62828;

    background: #fff0f0;

    padding: 12px;

    border-radius: 10px;

    margin-bottom: 10px;

    font-weight: bold;
}

</style>

</head>

<body>

<div class="cutie">

    <h1>
        💎 Shop Ruby&Sabi
    </h1>

    <h2>
        🔐 Administrare
    </h2>

    <p>
        Introdu parola pentru accesarea
        panoului de administrare.
    </p>

    ${mesajHTML}

    <form method="POST">

        <input
            type="password"
            name="password"
            placeholder="Parola"
            autocomplete="current-password"
            required
        >

        <button type="submit">
            🔓 Intră în Admin
        </button>

    </form>

</div>

</body>

</html>
`;

    return new Response(
        html,
        {
            status: 200,

            headers: {
                "content-type":
                    "text/html; charset=utf-8"
            }
        }
    );
}

export default async function (
    request: Request,
    context: any
): Promise<Response> {

    const parola =
        Netlify.env.get(
            "PROTECTED_PAGE_PASSWORD"
        );

    if (!parola) {

        return new Response(
            "PROTECTED_PAGE_PASSWORD nu este configurată în Netlify.",
            {
                status: 500,

                headers: {
                    "content-type":
                        "text/plain; charset=utf-8"
                }
            }
        );
    }

    const url =
        new URL(request.url);

    /*
     * IEȘIRE
     */

    if (
        url.searchParams.get("logout") === "1"
    ) {

        return new Response(
            null,
            {
                status: 302,

                headers: {

                    "location":
                        "/admin.html",

                    "set-cookie":
                        `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`
                }
            }
        );
    }

    /*
     * VERIFICĂ SESIUNEA
     */

    const autentificat =
        await isValidSession(
            request,
            parola
        );

    if (autentificat) {

        return context.next();
    }

    /*
     * VERIFICĂ PAROLA TRIMISĂ
     */

    if (
        request.method === "POST"
    ) {

        let parolaIntroduca =
            "";

        try {

            const form =
                await request.formData();

            parolaIntroduca =
                String(
                    form.get("password") || ""
                );

        } catch {

            parolaIntroduca =
                "";
        }

        if (
            parolaIntroduca === parola
        ) {

            const timestamp =
                Date.now();

            const signature =
                await createSignature(
                    parola,
                    String(timestamp)
                );

            const token =
                timestamp +
                "." +
                base64Url(signature);

            return new Response(
                null,
                {
                    status: 302,

                    headers: {

                        "location":
                            "/admin.html",

                        "set-cookie":
                            `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; Secure; SameSite=Strict`
                    }
                }
            );
        }

        return loginPage(
            "❌ Parolă incorectă."
        );
    }

    /*
     * NU ESTE AUTENTIFICAT
     */

    return loginPage();
}

export const config = {
    path: "/admin.html"
};