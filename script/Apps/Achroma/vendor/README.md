# Vendored transport

`libcurl-transport.mjs` is `@mercuryworkshop/libcurl-transport@2.0.6` `dist/index.mjs`,
unmodified (AGPL-3.0-only, libcurl.js 0.7.5 bundled with its wasm inlined as a data URI).

It is the transport layer the existing cgOS Scramjet build used (`transport: "libcurl"`),
pinned as a file because this repository has no bundler.

To refresh:

    npm pack @mercuryworkshop/libcurl-transport@2.0.6
    tar xzf mercuryworkshop-libcurl-transport-2.0.6.tgz
    cp package/dist/index.mjs script/Apps/Achroma/vendor/libcurl-transport.mjs

Keep it in sync with `/scramjet/scramjet.js` (Scramjet 3.0.0-alpha.1) and
`/controller/controller.api.js` (scramjet-controller 0.2.0-alpha.1).
