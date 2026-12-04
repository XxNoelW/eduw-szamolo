# EDUW Számoló

Mindennapi számológép, mértékegység-átváltó és valutaváltó az [EDUW](https://github.com/xxnoelw) gyűjteményből. Egy statikus oldal, build nélkül, követés nélkül.

**Éles cím:** [https://xxnoelw.github.io/eduw-szamolo/](https://xxnoelw.github.io/eduw-szamolo/)

A GitHub Pages a `main` ág gyökeréből szolgálja ki, ezért minden hivatkozás relatív: a `/eduw-szamolo/` alútvonalon is működik. A lapok állapota a hashben van: `#szamologep`, `#mertek`, `#valuta`.

## Mit tud

- **Tudományos számológép.** Zárójel, hatvány, gyök, szögfüggvény, log/ln, π és e, százalék, faktoriális, memória, fok/radián, billentyűzet és előzmények. A kifejezést egy saját elemző számolja ki, `eval` nélkül. A vessző és a pont is tizedesjel.
- **Mértékegység-átváltó.** Hossz, tömeg, hőmérséklet, terület, térfogat, sebesség, idő, adatméret. Csere gomb, és az eredmény gépelés közben frissül.
- **Valutaváltó.** Az Európai Központi Bank referenciaárait a [Frankfurter](https://frankfurter.dev) adja, kulcs nélkül. A forint és az euró elöl van. Az utolsó árfolyam a `localStorage`-ba kerül, így kapcsolat nélkül is számol, a dátummal és egy „utoljára mentve” jelzéssel.

A felület magyar, angolra váltható, és megjegyzi a választ. Világos és sötét mód is van. A megjelenés az EDUW családhoz tartozik: Outfit és Fraunces (latin-ext, saját tárhelyről), a `css/tokens.css` és `css/components.css` tokenekkel.

## Teszt

Node.js 20 vagy újabb kell, csomagtelepítés nem.

```bash
node --test
```

## Helyben, a Pages alútvonalával

A repó mappája fölötti könyvtárból:

```bash
cd ..
python3 -m http.server 8080
```

Majd: `http://localhost:8080/eduw-szamolo/`

## Licenc

Az Outfit és a Fraunces betűk az SIL Open Font License alatt állnak; a licencszöveg a `fonts/` mappában van.
