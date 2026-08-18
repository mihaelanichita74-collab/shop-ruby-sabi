const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = 3000;

const server = http.createServer((req, res) => {

    let pagina = req.url;

    if (pagina === "/") {
        pagina = "/index.html";
    }

    const fisier = path.resolve(
        __dirname,
        "." + pagina
    );

    console.log("Caut fisierul:", fisier);

    if (!fs.existsSync(fisier)) {

        res.writeHead(404, {
            "Content-Type": "text/plain; charset=utf-8"
        });

        res.end("Fisierul nu exista: " + fisier);

        return;
    }

    fs.readFile(fisier, (eroare, continut) => {

        if (eroare) {
            res.writeHead(500);
            res.end("Eroare la citirea fisierului.");
            return;
        }

        res.writeHead(200, {
            "Content-Type": "text/html; charset=utf-8"
        });

        res.end(continut);
    });

});

server.listen(PORT, () => {

    console.log("");
    console.log("SHOP RUBY&SABI");
    console.log("Server pornit!");
    console.log("http://localhost:3000");
    console.log("");

});