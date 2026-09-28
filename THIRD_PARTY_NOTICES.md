# Third-Party Notices

Codescry bundles third-party open-source software. This file lists every dependency that
ships in, or is used to produce, a Codescry desktop build, with the license each one is
distributed under.

**Do not edit by hand.** Regenerate with `npm run licenses` from `frontend/`
(see [frontend/scripts/gen-third-party-notices.mjs](frontend/scripts/gen-third-party-notices.mjs)).

Codescry itself is licensed under the terms in [LICENSE](LICENSE).

## The on-device model is not bundled

Codescry ships **no model weights**. The analysis model runs on your machine through a local
[Ollama](https://ollama.com) server (`127.0.0.1:11434`) that you install and manage yourself.
Ollama and any model you pull through it are **fetched separately and covered by their own
licenses** — Ollama's own license, plus the individual license of each model (for example the
Llama Community License, the Gemma Terms of Use, Apache-2.0, or MIT). Those terms differ per
model and some restrict commercial use or redistribution. Codescry grants you no rights to
those artifacts; review the license of any model you pull. Nothing in this file applies to them.

## Summary

| Ecosystem | Packages |
| --- | --- |
| npm (frontend, production dependencies) | 13 |
| Cargo (`src-tauri`, runtime dependencies) | 517 |
| Cargo (`src-tauri`, build-time dependencies) | 27 |
| **Total** | **557** |

Licenses in use across all 557 packages:

- MIT OR Apache-2.0 — 259
- MIT — 130
- Apache-2.0 OR MIT — 53
- MIT/Apache-2.0 — 24
- Unicode-3.0 — 18
- Zlib OR Apache-2.0 OR MIT — 18
- Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT — 5
- MPL-2.0 — 5
- OFL-1.1 — 4
- Unlicense OR MIT — 4
- Apache-2.0 OR ISC OR MIT — 3
- Apache-2.0/MIT — 3
- BSD-3-Clause — 3
- ISC — 3
- MIT OR Apache-2.0 OR Zlib — 3
- Apache-2.0 — 2
- BSD-3-Clause OR MIT OR Apache-2.0 — 2
- CDLA-Permissive-2.0 — 2
- MIT OR Apache-2.0 OR LGPL-2.1-or-later — 2
- Unlicense/MIT — 2
- (MIT OR Apache-2.0) AND Unicode-3.0 — 1
- 0BSD OR MIT OR Apache-2.0 — 1
- Apache-2.0 / MIT — 1
- Apache-2.0 AND ISC — 1
- Apache-2.0 AND MIT — 1
- Apache-2.0 OR BSL-1.0 — 1
- Apache-2.0 WITH LLVM-exception — 1
- BSD-3-Clause AND MIT — 1
- BSD-3-Clause/MIT — 1
- CC0-1.0 OR MIT-0 OR Apache-2.0 — 1
- MIT OR Zlib OR Apache-2.0 — 1
- Zlib — 1

## npm dependencies (`frontend/`)

Production dependencies only — devDependencies (test, lint, and build tooling) are not
redistributed and are excluded.

| Package | Version | License | Source |
| --- | --- | --- | --- |
| `@fontsource-variable/bricolage-grotesque` | 5.3.0 | OFL-1.1 | <https://github.com/fontsource/font-files> |
| `@fontsource/familjen-grotesk` | 5.3.0 | OFL-1.1 | <https://github.com/fontsource/font-files> |
| `@fontsource/jetbrains-mono` | 5.3.0 | OFL-1.1 | <https://github.com/fontsource/font-files> |
| `@fontsource/space-grotesk` | 5.3.0 | OFL-1.1 | <https://github.com/fontsource/font-files> |
| `@tauri-apps/api` | 2.12.0 | Apache-2.0 OR MIT | <https://github.com/tauri-apps/tauri> |
| `@tauri-apps/plugin-dialog` | 2.8.0 | MIT OR Apache-2.0 | <https://github.com/tauri-apps/plugins-workspace> |
| `cookie` | 1.1.1 | MIT | <https://github.com/jshttp/cookie> |
| `react` | 19.3.0 | MIT | <https://github.com/react/react> |
| `react-dom` | 19.3.0 | MIT | <https://github.com/react/react> |
| `react-router` | 7.18.4 | MIT | <https://github.com/remix-run/react-router> |
| `react-router-dom` | 7.18.4 | MIT | <https://github.com/remix-run/react-router> |
| `scheduler` | 0.28.0 | MIT | <https://github.com/react/react> |
| `set-cookie-parser` | 2.7.2 | MIT | <https://github.com/nfriedly/set-cookie-parser> |

## Cargo runtime dependencies (`src-tauri/`)

Crates linked into the shipped desktop binary. Resolved across **all** supported target
platforms (macOS, Windows, Linux), so any single build links a subset of this list.

| Package | Version | License | Source |
| --- | --- | --- | --- |
| `adler2` | 2.0.1 | 0BSD OR MIT OR Apache-2.0 | <https://crates.io/crates/adler2/2.0.1> |
| `aho-corasick` | 1.1.4 | Unlicense OR MIT | <https://crates.io/crates/aho-corasick/1.1.4> |
| `alloc-no-stdlib` | 2.0.4 | BSD-3-Clause | <https://crates.io/crates/alloc-no-stdlib/2.0.4> |
| `alloc-stdlib` | 0.2.4 | BSD-3-Clause | <https://crates.io/crates/alloc-stdlib/0.2.4> |
| `android_system_properties` | 0.1.5 | MIT/Apache-2.0 | <https://crates.io/crates/android_system_properties/0.1.5> |
| `anyhow` | 1.0.103 | MIT OR Apache-2.0 | <https://crates.io/crates/anyhow/1.0.103> |
| `arbitrary` | 1.4.2 | MIT OR Apache-2.0 | <https://crates.io/crates/arbitrary/1.4.2> |
| `async-broadcast` | 0.7.2 | MIT OR Apache-2.0 | <https://crates.io/crates/async-broadcast/0.7.2> |
| `async-channel` | 2.5.0 | Apache-2.0 OR MIT | <https://crates.io/crates/async-channel/2.5.0> |
| `async-executor` | 1.14.0 | Apache-2.0 OR MIT | <https://crates.io/crates/async-executor/1.14.0> |
| `async-io` | 2.6.0 | Apache-2.0 OR MIT | <https://crates.io/crates/async-io/2.6.0> |
| `async-lock` | 3.4.2 | Apache-2.0 OR MIT | <https://crates.io/crates/async-lock/3.4.2> |
| `async-process` | 2.5.0 | Apache-2.0 OR MIT | <https://crates.io/crates/async-process/2.5.0> |
| `async-recursion` | 1.1.1 | MIT OR Apache-2.0 | <https://crates.io/crates/async-recursion/1.1.1> |
| `async-signal` | 0.2.14 | Apache-2.0 OR MIT | <https://crates.io/crates/async-signal/0.2.14> |
| `async-task` | 4.7.1 | Apache-2.0 OR MIT | <https://crates.io/crates/async-task/4.7.1> |
| `async-trait` | 0.1.92 | MIT OR Apache-2.0 | <https://crates.io/crates/async-trait/0.1.92> |
| `atk` | 0.18.2 | MIT | <https://crates.io/crates/atk/0.18.2> |
| `atk-sys` | 0.18.2 | MIT | <https://crates.io/crates/atk-sys/0.18.2> |
| `atomic-waker` | 1.1.2 | Apache-2.0 OR MIT | <https://crates.io/crates/atomic-waker/1.1.2> |
| `base64` | 0.21.7 | MIT OR Apache-2.0 | <https://crates.io/crates/base64/0.21.7> |
| `base64` | 0.22.1 | MIT OR Apache-2.0 | <https://crates.io/crates/base64/0.22.1> |
| `base64` | 0.23.1 | MIT OR Apache-2.0 | <https://crates.io/crates/base64/0.23.1> |
| `bit-set` | 0.8.0 | Apache-2.0 OR MIT | <https://crates.io/crates/bit-set/0.8.0> |
| `bit-vec` | 0.8.0 | Apache-2.0 OR MIT | <https://crates.io/crates/bit-vec/0.8.0> |
| `bitflags` | 1.3.2 | MIT/Apache-2.0 | <https://crates.io/crates/bitflags/1.3.2> |
| `bitflags` | 2.13.0 | MIT OR Apache-2.0 | <https://crates.io/crates/bitflags/2.13.0> |
| `block-buffer` | 0.10.4 | MIT OR Apache-2.0 | <https://crates.io/crates/block-buffer/0.10.4> |
| `block-buffer` | 0.12.1 | MIT OR Apache-2.0 | <https://crates.io/crates/block-buffer/0.12.1> |
| `block2` | 0.6.2 | MIT | <https://crates.io/crates/block2/0.6.2> |
| `blocking` | 1.7.0 | Apache-2.0 OR MIT | <https://crates.io/crates/blocking/1.7.0> |
| `brotli` | 8.0.4 | BSD-3-Clause AND MIT | <https://crates.io/crates/brotli/8.0.4> |
| `brotli-decompressor` | 5.0.3 | BSD-3-Clause/MIT | <https://crates.io/crates/brotli-decompressor/5.0.3> |
| `bs58` | 0.5.1 | MIT/Apache-2.0 | <https://crates.io/crates/bs58/0.5.1> |
| `bumpalo` | 3.20.3 | MIT OR Apache-2.0 | <https://crates.io/crates/bumpalo/3.20.3> |
| `bytemuck` | 1.25.0 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/bytemuck/1.25.0> |
| `byteorder` | 1.5.0 | Unlicense OR MIT | <https://crates.io/crates/byteorder/1.5.0> |
| `bytes` | 1.12.0 | MIT | <https://crates.io/crates/bytes/1.12.0> |
| `cairo-rs` | 0.18.5 | MIT | <https://crates.io/crates/cairo-rs/0.18.5> |
| `cairo-sys-rs` | 0.18.2 | MIT | <https://crates.io/crates/cairo-sys-rs/0.18.2> |
| `camino` | 1.2.4 | MIT OR Apache-2.0 | <https://crates.io/crates/camino/1.2.4> |
| `cargo_metadata` | 0.19.2 | MIT | <https://crates.io/crates/cargo_metadata/0.19.2> |
| `cargo-platform` | 0.1.9 | MIT OR Apache-2.0 | <https://crates.io/crates/cargo-platform/0.1.9> |
| `cesu8` | 1.1.0 | Apache-2.0/MIT | <https://crates.io/crates/cesu8/1.1.0> |
| `cfb` | 0.7.3 | MIT | <https://crates.io/crates/cfb/0.7.3> |
| `cfg-if` | 1.0.4 | MIT OR Apache-2.0 | <https://crates.io/crates/cfg-if/1.0.4> |
| `chacha20` | 0.10.1 | MIT OR Apache-2.0 | <https://crates.io/crates/chacha20/0.10.1> |
| `chrono` | 0.4.45 | MIT OR Apache-2.0 | <https://crates.io/crates/chrono/0.4.45> |
| `combine` | 4.6.7 | MIT | <https://crates.io/crates/combine/4.6.7> |
| `concurrent-queue` | 2.5.0 | Apache-2.0 OR MIT | <https://crates.io/crates/concurrent-queue/2.5.0> |
| `const-oid` | 0.10.2 | Apache-2.0 OR MIT | <https://crates.io/crates/const-oid/0.10.2> |
| `cookie` | 0.18.1 | MIT OR Apache-2.0 | <https://crates.io/crates/cookie/0.18.1> |
| `core-foundation` | 0.9.4 | MIT OR Apache-2.0 | <https://crates.io/crates/core-foundation/0.9.4> |
| `core-foundation` | 0.10.1 | MIT OR Apache-2.0 | <https://crates.io/crates/core-foundation/0.10.1> |
| `core-foundation-sys` | 0.8.7 | MIT OR Apache-2.0 | <https://crates.io/crates/core-foundation-sys/0.8.7> |
| `core-graphics` | 0.25.0 | MIT OR Apache-2.0 | <https://crates.io/crates/core-graphics/0.25.0> |
| `core-graphics-types` | 0.2.0 | MIT OR Apache-2.0 | <https://crates.io/crates/core-graphics-types/0.2.0> |
| `cpufeatures` | 0.2.17 | MIT OR Apache-2.0 | <https://crates.io/crates/cpufeatures/0.2.17> |
| `cpufeatures` | 0.3.0 | MIT OR Apache-2.0 | <https://crates.io/crates/cpufeatures/0.3.0> |
| `crc32fast` | 1.5.0 | MIT OR Apache-2.0 | <https://crates.io/crates/crc32fast/1.5.0> |
| `crossbeam-channel` | 0.5.15 | MIT OR Apache-2.0 | <https://crates.io/crates/crossbeam-channel/0.5.15> |
| `crossbeam-utils` | 0.8.21 | MIT OR Apache-2.0 | <https://crates.io/crates/crossbeam-utils/0.8.21> |
| `crypto-common` | 0.1.7 | MIT OR Apache-2.0 | <https://crates.io/crates/crypto-common/0.1.7> |
| `crypto-common` | 0.2.2 | MIT OR Apache-2.0 | <https://crates.io/crates/crypto-common/0.2.2> |
| `cssparser` | 0.36.0 | MPL-2.0 | <https://crates.io/crates/cssparser/0.36.0> |
| `cssparser-macros` | 0.6.1 | MPL-2.0 | <https://crates.io/crates/cssparser-macros/0.6.1> |
| `ctor` | 0.8.0 | Apache-2.0 OR MIT | <https://crates.io/crates/ctor/0.8.0> |
| `ctor-proc-macro` | 0.0.7 | Apache-2.0 OR MIT | <https://crates.io/crates/ctor-proc-macro/0.0.7> |
| `darling` | 0.23.0 | MIT | <https://crates.io/crates/darling/0.23.0> |
| `darling_core` | 0.23.0 | MIT | <https://crates.io/crates/darling_core/0.23.0> |
| `darling_macro` | 0.23.0 | MIT | <https://crates.io/crates/darling_macro/0.23.0> |
| `dbus` | 0.9.12 | Apache-2.0/MIT | <https://crates.io/crates/dbus/0.9.12> |
| `deranged` | 0.5.8 | MIT OR Apache-2.0 | <https://crates.io/crates/deranged/0.5.8> |
| `derive_arbitrary` | 1.4.2 | MIT OR Apache-2.0 | <https://crates.io/crates/derive_arbitrary/1.4.2> |
| `derive_more` | 2.1.1 | MIT | <https://crates.io/crates/derive_more/2.1.1> |
| `derive_more-impl` | 2.1.1 | MIT | <https://crates.io/crates/derive_more-impl/2.1.1> |
| `digest` | 0.10.7 | MIT OR Apache-2.0 | <https://crates.io/crates/digest/0.10.7> |
| `digest` | 0.11.3 | MIT OR Apache-2.0 | <https://crates.io/crates/digest/0.11.3> |
| `dirs` | 6.0.0 | MIT OR Apache-2.0 | <https://crates.io/crates/dirs/6.0.0> |
| `dirs-sys` | 0.5.0 | MIT OR Apache-2.0 | <https://crates.io/crates/dirs-sys/0.5.0> |
| `dispatch2` | 0.3.1 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/dispatch2/0.3.1> |
| `displaydoc` | 0.2.6 | MIT OR Apache-2.0 | <https://crates.io/crates/displaydoc/0.2.6> |
| `dlopen2` | 0.8.2 | MIT | <https://crates.io/crates/dlopen2/0.8.2> |
| `dlopen2_derive` | 0.4.3 | MIT | <https://crates.io/crates/dlopen2_derive/0.4.3> |
| `dom_query` | 0.27.0 | MIT | <https://crates.io/crates/dom_query/0.27.0> |
| `dpi` | 0.1.2 | Apache-2.0 AND MIT | <https://crates.io/crates/dpi/0.1.2> |
| `dtoa` | 1.0.11 | MIT OR Apache-2.0 | <https://crates.io/crates/dtoa/1.0.11> |
| `dtoa-short` | 0.3.5 | MPL-2.0 | <https://crates.io/crates/dtoa-short/0.3.5> |
| `dtor` | 0.3.0 | Apache-2.0 OR MIT | <https://crates.io/crates/dtor/0.3.0> |
| `dtor-proc-macro` | 0.0.6 | Apache-2.0 OR MIT | <https://crates.io/crates/dtor-proc-macro/0.0.6> |
| `dunce` | 1.0.5 | CC0-1.0 OR MIT-0 OR Apache-2.0 | <https://crates.io/crates/dunce/1.0.5> |
| `dyn-clone` | 1.0.20 | MIT OR Apache-2.0 | <https://crates.io/crates/dyn-clone/1.0.20> |
| `embed_plist` | 1.2.2 | MIT OR Apache-2.0 | <https://crates.io/crates/embed_plist/1.2.2> |
| `endi` | 1.1.1 | MIT | <https://crates.io/crates/endi/1.1.1> |
| `enumflags2` | 0.7.12 | MIT OR Apache-2.0 | <https://crates.io/crates/enumflags2/0.7.12> |
| `enumflags2_derive` | 0.7.12 | MIT OR Apache-2.0 | <https://crates.io/crates/enumflags2_derive/0.7.12> |
| `equivalent` | 1.0.2 | Apache-2.0 OR MIT | <https://crates.io/crates/equivalent/1.0.2> |
| `erased-serde` | 0.4.10 | MIT OR Apache-2.0 | <https://crates.io/crates/erased-serde/0.4.10> |
| `errno` | 0.3.14 | MIT OR Apache-2.0 | <https://crates.io/crates/errno/0.3.14> |
| `event-listener` | 5.4.2 | Apache-2.0 OR MIT | <https://crates.io/crates/event-listener/5.4.2> |
| `event-listener-strategy` | 0.5.4 | Apache-2.0 OR MIT | <https://crates.io/crates/event-listener-strategy/0.5.4> |
| `fallible-iterator` | 0.3.0 | MIT/Apache-2.0 | <https://crates.io/crates/fallible-iterator/0.3.0> |
| `fallible-streaming-iterator` | 0.1.9 | MIT/Apache-2.0 | <https://crates.io/crates/fallible-streaming-iterator/0.1.9> |
| `fastrand` | 2.4.1 | Apache-2.0 OR MIT | <https://crates.io/crates/fastrand/2.4.1> |
| `fdeflate` | 0.3.7 | MIT OR Apache-2.0 | <https://crates.io/crates/fdeflate/0.3.7> |
| `field-offset` | 0.3.6 | MIT OR Apache-2.0 | <https://crates.io/crates/field-offset/0.3.6> |
| `filetime` | 0.2.29 | MIT/Apache-2.0 | <https://crates.io/crates/filetime/0.2.29> |
| `flate2` | 1.1.9 | MIT OR Apache-2.0 | <https://crates.io/crates/flate2/1.1.9> |
| `fnv` | 1.0.7 | Apache-2.0 / MIT | <https://crates.io/crates/fnv/1.0.7> |
| `foldhash` | 0.2.0 | Zlib | <https://crates.io/crates/foldhash/0.2.0> |
| `foreign-types` | 0.5.0 | MIT/Apache-2.0 | <https://crates.io/crates/foreign-types/0.5.0> |
| `foreign-types-macros` | 0.2.3 | MIT/Apache-2.0 | <https://crates.io/crates/foreign-types-macros/0.2.3> |
| `foreign-types-shared` | 0.3.1 | MIT/Apache-2.0 | <https://crates.io/crates/foreign-types-shared/0.3.1> |
| `form_urlencoded` | 1.2.2 | MIT OR Apache-2.0 | <https://crates.io/crates/form_urlencoded/1.2.2> |
| `futures-channel` | 0.3.32 | MIT OR Apache-2.0 | <https://crates.io/crates/futures-channel/0.3.32> |
| `futures-core` | 0.3.34 | MIT OR Apache-2.0 | <https://crates.io/crates/futures-core/0.3.34> |
| `futures-executor` | 0.3.32 | MIT OR Apache-2.0 | <https://crates.io/crates/futures-executor/0.3.32> |
| `futures-io` | 0.3.34 | MIT OR Apache-2.0 | <https://crates.io/crates/futures-io/0.3.34> |
| `futures-lite` | 2.6.1 | Apache-2.0 OR MIT | <https://crates.io/crates/futures-lite/2.6.1> |
| `futures-macro` | 0.3.34 | MIT OR Apache-2.0 | <https://crates.io/crates/futures-macro/0.3.34> |
| `futures-sink` | 0.3.34 | MIT OR Apache-2.0 | <https://crates.io/crates/futures-sink/0.3.34> |
| `futures-task` | 0.3.34 | MIT OR Apache-2.0 | <https://crates.io/crates/futures-task/0.3.34> |
| `futures-util` | 0.3.34 | MIT OR Apache-2.0 | <https://crates.io/crates/futures-util/0.3.34> |
| `gdk` | 0.18.2 | MIT | <https://crates.io/crates/gdk/0.18.2> |
| `gdk-pixbuf` | 0.18.5 | MIT | <https://crates.io/crates/gdk-pixbuf/0.18.5> |
| `gdk-pixbuf-sys` | 0.18.0 | MIT | <https://crates.io/crates/gdk-pixbuf-sys/0.18.0> |
| `gdk-sys` | 0.18.2 | MIT | <https://crates.io/crates/gdk-sys/0.18.2> |
| `gdkwayland-sys` | 0.18.2 | MIT | <https://crates.io/crates/gdkwayland-sys/0.18.2> |
| `gdkx11` | 0.18.2 | MIT | <https://crates.io/crates/gdkx11/0.18.2> |
| `gdkx11-sys` | 0.18.2 | MIT | <https://crates.io/crates/gdkx11-sys/0.18.2> |
| `generic-array` | 0.14.7 | MIT | <https://crates.io/crates/generic-array/0.14.7> |
| `getrandom` | 0.2.17 | MIT OR Apache-2.0 | <https://crates.io/crates/getrandom/0.2.17> |
| `getrandom` | 0.3.4 | MIT OR Apache-2.0 | <https://crates.io/crates/getrandom/0.3.4> |
| `getrandom` | 0.4.3 | MIT OR Apache-2.0 | <https://crates.io/crates/getrandom/0.4.3> |
| `gio` | 0.18.4 | MIT | <https://crates.io/crates/gio/0.18.4> |
| `gio-sys` | 0.18.1 | MIT | <https://crates.io/crates/gio-sys/0.18.1> |
| `glib` | 0.18.5 | MIT | <https://crates.io/crates/glib/0.18.5> |
| `glib-macros` | 0.18.5 | MIT | <https://crates.io/crates/glib-macros/0.18.5> |
| `glib-sys` | 0.18.1 | MIT | <https://crates.io/crates/glib-sys/0.18.1> |
| `glob` | 0.3.3 | MIT OR Apache-2.0 | <https://crates.io/crates/glob/0.3.3> |
| `gobject-sys` | 0.18.0 | MIT | <https://crates.io/crates/gobject-sys/0.18.0> |
| `gtk` | 0.18.2 | MIT | <https://crates.io/crates/gtk/0.18.2> |
| `gtk-sys` | 0.18.2 | MIT | <https://crates.io/crates/gtk-sys/0.18.2> |
| `gtk3-macros` | 0.18.2 | MIT | <https://crates.io/crates/gtk3-macros/0.18.2> |
| `hashbrown` | 0.12.3 | MIT OR Apache-2.0 | <https://crates.io/crates/hashbrown/0.12.3> |
| `hashbrown` | 0.16.1 | MIT OR Apache-2.0 | <https://crates.io/crates/hashbrown/0.16.1> |
| `hashbrown` | 0.17.1 | MIT OR Apache-2.0 | <https://crates.io/crates/hashbrown/0.17.1> |
| `hashlink` | 0.12.2 | MIT OR Apache-2.0 | <https://crates.io/crates/hashlink/0.12.2> |
| `heck` | 0.4.1 | MIT OR Apache-2.0 | <https://crates.io/crates/heck/0.4.1> |
| `heck` | 0.5.0 | MIT OR Apache-2.0 | <https://crates.io/crates/heck/0.5.0> |
| `hermit-abi` | 0.5.3 | MIT OR Apache-2.0 | <https://crates.io/crates/hermit-abi/0.5.3> |
| `hex` | 0.4.3 | MIT OR Apache-2.0 | <https://crates.io/crates/hex/0.4.3> |
| `html5ever` | 0.38.0 | MIT OR Apache-2.0 | <https://crates.io/crates/html5ever/0.38.0> |
| `http` | 1.4.2 | MIT OR Apache-2.0 | <https://crates.io/crates/http/1.4.2> |
| `http-body` | 1.0.1 | MIT | <https://crates.io/crates/http-body/1.0.1> |
| `http-body-util` | 0.1.3 | MIT | <https://crates.io/crates/http-body-util/0.1.3> |
| `http-range` | 0.1.5 | MIT | <https://crates.io/crates/http-range/0.1.5> |
| `httparse` | 1.10.1 | MIT OR Apache-2.0 | <https://crates.io/crates/httparse/1.10.1> |
| `hybrid-array` | 0.4.15 | MIT OR Apache-2.0 | <https://crates.io/crates/hybrid-array/0.4.15> |
| `hyper` | 1.10.1 | MIT | <https://crates.io/crates/hyper/1.10.1> |
| `hyper-rustls` | 0.27.9 | Apache-2.0 OR ISC OR MIT | <https://crates.io/crates/hyper-rustls/0.27.9> |
| `hyper-util` | 0.1.20 | MIT | <https://crates.io/crates/hyper-util/0.1.20> |
| `iana-time-zone` | 0.1.65 | MIT OR Apache-2.0 | <https://crates.io/crates/iana-time-zone/0.1.65> |
| `iana-time-zone-haiku` | 0.1.2 | MIT OR Apache-2.0 | <https://crates.io/crates/iana-time-zone-haiku/0.1.2> |
| `ico` | 0.5.0 | MIT | <https://crates.io/crates/ico/0.5.0> |
| `icu_collections` | 2.2.0 | Unicode-3.0 | <https://crates.io/crates/icu_collections/2.2.0> |
| `icu_locale_core` | 2.2.0 | Unicode-3.0 | <https://crates.io/crates/icu_locale_core/2.2.0> |
| `icu_normalizer` | 2.2.0 | Unicode-3.0 | <https://crates.io/crates/icu_normalizer/2.2.0> |
| `icu_normalizer_data` | 2.2.0 | Unicode-3.0 | <https://crates.io/crates/icu_normalizer_data/2.2.0> |
| `icu_properties` | 2.2.0 | Unicode-3.0 | <https://crates.io/crates/icu_properties/2.2.0> |
| `icu_properties_data` | 2.2.0 | Unicode-3.0 | <https://crates.io/crates/icu_properties_data/2.2.0> |
| `icu_provider` | 2.2.0 | Unicode-3.0 | <https://crates.io/crates/icu_provider/2.2.0> |
| `ident_case` | 1.0.1 | MIT/Apache-2.0 | <https://crates.io/crates/ident_case/1.0.1> |
| `idna` | 1.1.0 | MIT OR Apache-2.0 | <https://crates.io/crates/idna/1.1.0> |
| `idna_adapter` | 1.2.2 | Apache-2.0 OR MIT | <https://crates.io/crates/idna_adapter/1.2.2> |
| `indexmap` | 1.9.3 | Apache-2.0 OR MIT | <https://crates.io/crates/indexmap/1.9.3> |
| `indexmap` | 2.14.0 | Apache-2.0 OR MIT | <https://crates.io/crates/indexmap/2.14.0> |
| `infer` | 0.19.0 | MIT | <https://crates.io/crates/infer/0.19.0> |
| `ipnet` | 2.12.0 | MIT OR Apache-2.0 | <https://crates.io/crates/ipnet/2.12.0> |
| `is-docker` | 0.2.0 | MIT | <https://crates.io/crates/is-docker/0.2.0> |
| `is-wsl` | 0.4.0 | MIT | <https://crates.io/crates/is-wsl/0.4.0> |
| `itoa` | 1.0.18 | MIT OR Apache-2.0 | <https://crates.io/crates/itoa/1.0.18> |
| `javascriptcore-rs` | 1.1.2 | MIT | <https://crates.io/crates/javascriptcore-rs/1.1.2> |
| `javascriptcore-rs-sys` | 1.1.1 | MIT | <https://crates.io/crates/javascriptcore-rs-sys/1.1.1> |
| `jni` | 0.21.1 | MIT/Apache-2.0 | <https://crates.io/crates/jni/0.21.1> |
| `jni` | 0.22.4 | MIT OR Apache-2.0 | <https://crates.io/crates/jni/0.22.4> |
| `jni-macros` | 0.22.4 | MIT OR Apache-2.0 | <https://crates.io/crates/jni-macros/0.22.4> |
| `jni-sys` | 0.3.1 | MIT OR Apache-2.0 | <https://crates.io/crates/jni-sys/0.3.1> |
| `jni-sys` | 0.4.1 | MIT OR Apache-2.0 | <https://crates.io/crates/jni-sys/0.4.1> |
| `jni-sys-macros` | 0.4.1 | MIT OR Apache-2.0 | <https://crates.io/crates/jni-sys-macros/0.4.1> |
| `js-sys` | 0.3.103 | MIT OR Apache-2.0 | <https://crates.io/crates/js-sys/0.3.103> |
| `json-patch` | 3.0.1 | MIT/Apache-2.0 | <https://crates.io/crates/json-patch/3.0.1> |
| `jsonptr` | 0.6.3 | MIT OR Apache-2.0 | <https://crates.io/crates/jsonptr/0.6.3> |
| `keyboard-types` | 0.7.0 | MIT OR Apache-2.0 | <https://crates.io/crates/keyboard-types/0.7.0> |
| `libappindicator` | 0.9.0 | Apache-2.0 OR MIT | <https://crates.io/crates/libappindicator/0.9.0> |
| `libappindicator-sys` | 0.9.0 | Apache-2.0 OR MIT | <https://crates.io/crates/libappindicator-sys/0.9.0> |
| `libc` | 0.2.186 | MIT OR Apache-2.0 | <https://crates.io/crates/libc/0.2.186> |
| `libdbus-sys` | 0.2.7 | Apache-2.0/MIT | <https://crates.io/crates/libdbus-sys/0.2.7> |
| `libloading` | 0.7.4 | ISC | <https://crates.io/crates/libloading/0.7.4> |
| `libredox` | 0.1.18 | MIT | <https://crates.io/crates/libredox/0.1.18> |
| `libsqlite3-sys` | 0.38.2 | MIT | <https://crates.io/crates/libsqlite3-sys/0.38.2> |
| `linux-raw-sys` | 0.12.1 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | <https://crates.io/crates/linux-raw-sys/0.12.1> |
| `litemap` | 0.8.2 | Unicode-3.0 | <https://crates.io/crates/litemap/0.8.2> |
| `lock_api` | 0.4.14 | MIT OR Apache-2.0 | <https://crates.io/crates/lock_api/0.4.14> |
| `log` | 0.4.33 | MIT OR Apache-2.0 | <https://crates.io/crates/log/0.4.33> |
| `lru-slab` | 0.1.2 | MIT OR Apache-2.0 OR Zlib | <https://crates.io/crates/lru-slab/0.1.2> |
| `markup5ever` | 0.38.0 | MIT OR Apache-2.0 | <https://crates.io/crates/markup5ever/0.38.0> |
| `memchr` | 2.8.2 | Unlicense OR MIT | <https://crates.io/crates/memchr/2.8.2> |
| `memoffset` | 0.9.1 | MIT | <https://crates.io/crates/memoffset/0.9.1> |
| `mime` | 0.3.17 | MIT OR Apache-2.0 | <https://crates.io/crates/mime/0.3.17> |
| `minisign-verify` | 0.2.5 | MIT | <https://crates.io/crates/minisign-verify/0.2.5> |
| `miniz_oxide` | 0.8.9 | MIT OR Zlib OR Apache-2.0 | <https://crates.io/crates/miniz_oxide/0.8.9> |
| `mio` | 1.2.1 | MIT | <https://crates.io/crates/mio/1.2.1> |
| `muda` | 0.19.3 | Apache-2.0 OR MIT | <https://crates.io/crates/muda/0.19.3> |
| `ndk` | 0.9.0 | MIT OR Apache-2.0 | <https://crates.io/crates/ndk/0.9.0> |
| `ndk-sys` | 0.6.0+11769913 | MIT OR Apache-2.0 | <https://crates.io/crates/ndk-sys/0.6.0+11769913> |
| `new_debug_unreachable` | 1.0.6 | MIT | <https://crates.io/crates/new_debug_unreachable/1.0.6> |
| `num_enum` | 0.7.6 | BSD-3-Clause OR MIT OR Apache-2.0 | <https://crates.io/crates/num_enum/0.7.6> |
| `num_enum_derive` | 0.7.6 | BSD-3-Clause OR MIT OR Apache-2.0 | <https://crates.io/crates/num_enum_derive/0.7.6> |
| `num-conv` | 0.2.2 | MIT OR Apache-2.0 | <https://crates.io/crates/num-conv/0.2.2> |
| `num-traits` | 0.2.19 | MIT OR Apache-2.0 | <https://crates.io/crates/num-traits/0.2.19> |
| `objc2` | 0.6.4 | MIT | <https://crates.io/crates/objc2/0.6.4> |
| `objc2-app-kit` | 0.3.2 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-app-kit/0.3.2> |
| `objc2-cloud-kit` | 0.3.2 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-cloud-kit/0.3.2> |
| `objc2-core-data` | 0.3.2 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-core-data/0.3.2> |
| `objc2-core-foundation` | 0.3.2 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-core-foundation/0.3.2> |
| `objc2-core-graphics` | 0.3.2 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-core-graphics/0.3.2> |
| `objc2-core-image` | 0.3.2 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-core-image/0.3.2> |
| `objc2-core-location` | 0.3.2 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-core-location/0.3.2> |
| `objc2-core-text` | 0.3.2 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-core-text/0.3.2> |
| `objc2-encode` | 4.1.0 | MIT | <https://crates.io/crates/objc2-encode/4.1.0> |
| `objc2-exception-helper` | 0.1.1 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-exception-helper/0.1.1> |
| `objc2-foundation` | 0.3.2 | MIT | <https://crates.io/crates/objc2-foundation/0.3.2> |
| `objc2-io-surface` | 0.3.2 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-io-surface/0.3.2> |
| `objc2-osa-kit` | 0.3.2 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-osa-kit/0.3.2> |
| `objc2-quartz-core` | 0.3.2 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-quartz-core/0.3.2> |
| `objc2-ui-kit` | 0.3.2 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-ui-kit/0.3.2> |
| `objc2-user-notifications` | 0.3.2 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-user-notifications/0.3.2> |
| `objc2-web-kit` | 0.3.2 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/objc2-web-kit/0.3.2> |
| `once_cell` | 1.21.4 | MIT OR Apache-2.0 | <https://crates.io/crates/once_cell/1.21.4> |
| `open` | 5.4.3 | MIT | <https://crates.io/crates/open/5.4.3> |
| `openssl-probe` | 0.2.1 | MIT OR Apache-2.0 | <https://crates.io/crates/openssl-probe/0.2.1> |
| `option-ext` | 0.2.0 | MPL-2.0 | <https://crates.io/crates/option-ext/0.2.0> |
| `ordered-stream` | 0.2.0 | MIT OR Apache-2.0 | <https://crates.io/crates/ordered-stream/0.2.0> |
| `osakit` | 0.3.1 | MIT OR Apache-2.0 | <https://crates.io/crates/osakit/0.3.1> |
| `pango` | 0.18.3 | MIT | <https://crates.io/crates/pango/0.18.3> |
| `pango-sys` | 0.18.0 | MIT | <https://crates.io/crates/pango-sys/0.18.0> |
| `parking` | 2.2.1 | Apache-2.0 OR MIT | <https://crates.io/crates/parking/2.2.1> |
| `parking_lot` | 0.12.5 | MIT OR Apache-2.0 | <https://crates.io/crates/parking_lot/0.12.5> |
| `parking_lot_core` | 0.9.12 | MIT OR Apache-2.0 | <https://crates.io/crates/parking_lot_core/0.9.12> |
| `percent-encoding` | 2.3.2 | MIT OR Apache-2.0 | <https://crates.io/crates/percent-encoding/2.3.2> |
| `phf` | 0.13.1 | MIT | <https://crates.io/crates/phf/0.13.1> |
| `phf_generator` | 0.13.1 | MIT | <https://crates.io/crates/phf_generator/0.13.1> |
| `phf_macros` | 0.13.1 | MIT | <https://crates.io/crates/phf_macros/0.13.1> |
| `phf_shared` | 0.13.1 | MIT | <https://crates.io/crates/phf_shared/0.13.1> |
| `pin-project-lite` | 0.2.17 | Apache-2.0 OR MIT | <https://crates.io/crates/pin-project-lite/0.2.17> |
| `piper` | 0.2.5 | MIT OR Apache-2.0 | <https://crates.io/crates/piper/0.2.5> |
| `plist` | 1.10.0 | MIT | <https://crates.io/crates/plist/1.10.0> |
| `png` | 0.17.16 | MIT OR Apache-2.0 | <https://crates.io/crates/png/0.17.16> |
| `png` | 0.18.1 | MIT OR Apache-2.0 | <https://crates.io/crates/png/0.18.1> |
| `polling` | 3.11.0 | Apache-2.0 OR MIT | <https://crates.io/crates/polling/3.11.0> |
| `potential_utf` | 0.1.5 | Unicode-3.0 | <https://crates.io/crates/potential_utf/0.1.5> |
| `powerfmt` | 0.2.0 | MIT OR Apache-2.0 | <https://crates.io/crates/powerfmt/0.2.0> |
| `precomputed-hash` | 0.1.1 | MIT | <https://crates.io/crates/precomputed-hash/0.1.1> |
| `proc-macro-crate` | 1.3.1 | MIT OR Apache-2.0 | <https://crates.io/crates/proc-macro-crate/1.3.1> |
| `proc-macro-crate` | 2.0.2 | MIT OR Apache-2.0 | <https://crates.io/crates/proc-macro-crate/2.0.2> |
| `proc-macro-crate` | 3.5.0 | MIT OR Apache-2.0 | <https://crates.io/crates/proc-macro-crate/3.5.0> |
| `proc-macro-error` | 1.0.4 | MIT OR Apache-2.0 | <https://crates.io/crates/proc-macro-error/1.0.4> |
| `proc-macro-error-attr` | 1.0.4 | MIT OR Apache-2.0 | <https://crates.io/crates/proc-macro-error-attr/1.0.4> |
| `proc-macro2` | 1.0.106 | MIT OR Apache-2.0 | <https://crates.io/crates/proc-macro2/1.0.106> |
| `quick-xml` | 0.41.0 | MIT | <https://crates.io/crates/quick-xml/0.41.0> |
| `quinn` | 0.11.11 | MIT OR Apache-2.0 | <https://crates.io/crates/quinn/0.11.11> |
| `quinn-proto` | 0.11.16 | MIT OR Apache-2.0 | <https://crates.io/crates/quinn-proto/0.11.16> |
| `quinn-udp` | 0.5.15 | MIT OR Apache-2.0 | <https://crates.io/crates/quinn-udp/0.5.15> |
| `quote` | 1.0.46 | MIT OR Apache-2.0 | <https://crates.io/crates/quote/1.0.46> |
| `r-efi` | 5.3.0 | MIT OR Apache-2.0 OR LGPL-2.1-or-later | <https://crates.io/crates/r-efi/5.3.0> |
| `r-efi` | 6.0.0 | MIT OR Apache-2.0 OR LGPL-2.1-or-later | <https://crates.io/crates/r-efi/6.0.0> |
| `rand` | 0.10.2 | MIT OR Apache-2.0 | <https://crates.io/crates/rand/0.10.2> |
| `rand_core` | 0.10.1 | MIT OR Apache-2.0 | <https://crates.io/crates/rand_core/0.10.1> |
| `rand_pcg` | 0.10.2 | MIT OR Apache-2.0 | <https://crates.io/crates/rand_pcg/0.10.2> |
| `raw-window-handle` | 0.6.2 | MIT OR Apache-2.0 OR Zlib | <https://crates.io/crates/raw-window-handle/0.6.2> |
| `redox_syscall` | 0.5.18 | MIT | <https://crates.io/crates/redox_syscall/0.5.18> |
| `redox_users` | 0.5.2 | MIT | <https://crates.io/crates/redox_users/0.5.2> |
| `ref-cast` | 1.0.25 | MIT OR Apache-2.0 | <https://crates.io/crates/ref-cast/1.0.25> |
| `ref-cast-impl` | 1.0.25 | MIT OR Apache-2.0 | <https://crates.io/crates/ref-cast-impl/1.0.25> |
| `regex` | 1.12.4 | MIT OR Apache-2.0 | <https://crates.io/crates/regex/1.12.4> |
| `regex-automata` | 0.4.14 | MIT OR Apache-2.0 | <https://crates.io/crates/regex-automata/0.4.14> |
| `regex-syntax` | 0.8.11 | MIT OR Apache-2.0 | <https://crates.io/crates/regex-syntax/0.8.11> |
| `reqwest` | 0.12.28 | MIT OR Apache-2.0 | <https://crates.io/crates/reqwest/0.12.28> |
| `reqwest` | 0.13.4 | MIT OR Apache-2.0 | <https://crates.io/crates/reqwest/0.13.4> |
| `rfd` | 0.16.0 | MIT | <https://crates.io/crates/rfd/0.16.0> |
| `ring` | 0.17.14 | Apache-2.0 AND ISC | <https://crates.io/crates/ring/0.17.14> |
| `rsqlite-vfs` | 0.1.1 | MIT | <https://crates.io/crates/rsqlite-vfs/0.1.1> |
| `rusqlite` | 0.40.2 | MIT | <https://crates.io/crates/rusqlite/0.40.2> |
| `rustc-hash` | 2.1.3 | Apache-2.0 OR MIT | <https://crates.io/crates/rustc-hash/2.1.3> |
| `rustix` | 1.1.4 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | <https://crates.io/crates/rustix/1.1.4> |
| `rustls` | 0.23.41 | Apache-2.0 OR ISC OR MIT | <https://crates.io/crates/rustls/0.23.41> |
| `rustls-native-certs` | 0.8.4 | Apache-2.0 OR ISC OR MIT | <https://crates.io/crates/rustls-native-certs/0.8.4> |
| `rustls-pki-types` | 1.15.0 | MIT OR Apache-2.0 | <https://crates.io/crates/rustls-pki-types/1.15.0> |
| `rustls-platform-verifier` | 0.7.0 | MIT OR Apache-2.0 | <https://crates.io/crates/rustls-platform-verifier/0.7.0> |
| `rustls-platform-verifier-android` | 0.1.1 | MIT OR Apache-2.0 | <https://crates.io/crates/rustls-platform-verifier-android/0.1.1> |
| `rustls-webpki` | 0.103.13 | ISC | <https://crates.io/crates/rustls-webpki/0.103.13> |
| `rustversion` | 1.0.22 | MIT OR Apache-2.0 | <https://crates.io/crates/rustversion/1.0.22> |
| `ryu` | 1.0.23 | Apache-2.0 OR BSL-1.0 | <https://crates.io/crates/ryu/1.0.23> |
| `same-file` | 1.0.6 | Unlicense/MIT | <https://crates.io/crates/same-file/1.0.6> |
| `schannel` | 0.1.29 | MIT | <https://crates.io/crates/schannel/0.1.29> |
| `schemars` | 0.8.22 | MIT | <https://crates.io/crates/schemars/0.8.22> |
| `schemars` | 0.9.0 | MIT | <https://crates.io/crates/schemars/0.9.0> |
| `schemars` | 1.2.1 | MIT | <https://crates.io/crates/schemars/1.2.1> |
| `schemars_derive` | 0.8.22 | MIT | <https://crates.io/crates/schemars_derive/0.8.22> |
| `scopeguard` | 1.2.0 | MIT OR Apache-2.0 | <https://crates.io/crates/scopeguard/1.2.0> |
| `security-framework` | 3.7.0 | MIT OR Apache-2.0 | <https://crates.io/crates/security-framework/3.7.0> |
| `security-framework-sys` | 2.17.0 | MIT OR Apache-2.0 | <https://crates.io/crates/security-framework-sys/2.17.0> |
| `selectors` | 0.36.1 | MPL-2.0 | <https://crates.io/crates/selectors/0.36.1> |
| `semver` | 1.0.28 | MIT OR Apache-2.0 | <https://crates.io/crates/semver/1.0.28> |
| `serde` | 1.0.229 | MIT OR Apache-2.0 | <https://crates.io/crates/serde/1.0.229> |
| `serde_core` | 1.0.229 | MIT OR Apache-2.0 | <https://crates.io/crates/serde_core/1.0.229> |
| `serde_derive` | 1.0.229 | MIT OR Apache-2.0 | <https://crates.io/crates/serde_derive/1.0.229> |
| `serde_derive_internals` | 0.29.1 | MIT OR Apache-2.0 | <https://crates.io/crates/serde_derive_internals/0.29.1> |
| `serde_json` | 1.0.151 | MIT OR Apache-2.0 | <https://crates.io/crates/serde_json/1.0.151> |
| `serde_repr` | 0.1.20 | MIT OR Apache-2.0 | <https://crates.io/crates/serde_repr/0.1.20> |
| `serde_spanned` | 0.6.9 | MIT OR Apache-2.0 | <https://crates.io/crates/serde_spanned/0.6.9> |
| `serde_spanned` | 1.1.1 | MIT OR Apache-2.0 | <https://crates.io/crates/serde_spanned/1.1.1> |
| `serde_urlencoded` | 0.7.1 | MIT/Apache-2.0 | <https://crates.io/crates/serde_urlencoded/0.7.1> |
| `serde_with` | 3.21.0 | MIT OR Apache-2.0 | <https://crates.io/crates/serde_with/3.21.0> |
| `serde_with_macros` | 3.21.0 | MIT OR Apache-2.0 | <https://crates.io/crates/serde_with_macros/3.21.0> |
| `serde-untagged` | 0.1.9 | MIT OR Apache-2.0 | <https://crates.io/crates/serde-untagged/0.1.9> |
| `serialize-to-javascript` | 0.1.2 | MIT OR Apache-2.0 | <https://crates.io/crates/serialize-to-javascript/0.1.2> |
| `serialize-to-javascript-impl` | 0.1.2 | MIT OR Apache-2.0 | <https://crates.io/crates/serialize-to-javascript-impl/0.1.2> |
| `servo_arc` | 0.4.3 | MIT OR Apache-2.0 | <https://crates.io/crates/servo_arc/0.4.3> |
| `sha2` | 0.10.9 | MIT OR Apache-2.0 | <https://crates.io/crates/sha2/0.10.9> |
| `sha2` | 0.11.0 | MIT OR Apache-2.0 | <https://crates.io/crates/sha2/0.11.0> |
| `signal-hook-registry` | 1.4.8 | MIT OR Apache-2.0 | <https://crates.io/crates/signal-hook-registry/1.4.8> |
| `simd_cesu8` | 1.2.0 | Apache-2.0 OR MIT | <https://crates.io/crates/simd_cesu8/1.2.0> |
| `simd-adler32` | 0.3.9 | MIT | <https://crates.io/crates/simd-adler32/0.3.9> |
| `simdutf8` | 0.1.5 | MIT OR Apache-2.0 | <https://crates.io/crates/simdutf8/0.1.5> |
| `siphasher` | 1.0.3 | MIT/Apache-2.0 | <https://crates.io/crates/siphasher/1.0.3> |
| `slab` | 0.4.12 | MIT | <https://crates.io/crates/slab/0.4.12> |
| `smallvec` | 1.15.2 | MIT OR Apache-2.0 | <https://crates.io/crates/smallvec/1.15.2> |
| `socket2` | 0.6.4 | MIT OR Apache-2.0 | <https://crates.io/crates/socket2/0.6.4> |
| `softbuffer` | 0.4.8 | MIT OR Apache-2.0 | <https://crates.io/crates/softbuffer/0.4.8> |
| `soup3` | 0.5.0 | MIT | <https://crates.io/crates/soup3/0.5.0> |
| `soup3-sys` | 0.5.0 | MIT | <https://crates.io/crates/soup3-sys/0.5.0> |
| `sqlite-wasm-rs` | 0.5.5 | MIT | <https://crates.io/crates/sqlite-wasm-rs/0.5.5> |
| `stable_deref_trait` | 1.2.1 | MIT OR Apache-2.0 | <https://crates.io/crates/stable_deref_trait/1.2.1> |
| `string_cache` | 0.9.0 | MIT OR Apache-2.0 | <https://crates.io/crates/string_cache/0.9.0> |
| `strsim` | 0.11.1 | MIT | <https://crates.io/crates/strsim/0.11.1> |
| `subtle` | 2.6.1 | BSD-3-Clause | <https://crates.io/crates/subtle/2.6.1> |
| `swift-rs` | 1.0.7 | MIT OR Apache-2.0 | <https://crates.io/crates/swift-rs/1.0.7> |
| `syn` | 1.0.109 | MIT OR Apache-2.0 | <https://crates.io/crates/syn/1.0.109> |
| `syn` | 2.0.118 | MIT OR Apache-2.0 | <https://crates.io/crates/syn/2.0.118> |
| `syn` | 3.0.4 | MIT OR Apache-2.0 | <https://crates.io/crates/syn/3.0.4> |
| `sync_wrapper` | 1.0.2 | Apache-2.0 | <https://crates.io/crates/sync_wrapper/1.0.2> |
| `synstructure` | 0.13.2 | MIT | <https://crates.io/crates/synstructure/0.13.2> |
| `system-configuration` | 0.7.0 | MIT OR Apache-2.0 | <https://crates.io/crates/system-configuration/0.7.0> |
| `system-configuration-sys` | 0.6.0 | MIT OR Apache-2.0 | <https://crates.io/crates/system-configuration-sys/0.6.0> |
| `tao` | 0.35.3 | Apache-2.0 | <https://crates.io/crates/tao/0.35.3> |
| `tao-macros` | 0.1.3 | MIT OR Apache-2.0 | <https://crates.io/crates/tao-macros/0.1.3> |
| `tar` | 0.4.46 | MIT OR Apache-2.0 | <https://crates.io/crates/tar/0.4.46> |
| `tauri` | 2.11.6 | Apache-2.0 OR MIT | <https://crates.io/crates/tauri/2.11.6> |
| `tauri-codegen` | 2.6.3 | Apache-2.0 OR MIT | <https://crates.io/crates/tauri-codegen/2.6.3> |
| `tauri-macros` | 2.6.3 | Apache-2.0 OR MIT | <https://crates.io/crates/tauri-macros/2.6.3> |
| `tauri-plugin-dialog` | 2.7.3 | Apache-2.0 OR MIT | <https://crates.io/crates/tauri-plugin-dialog/2.7.3> |
| `tauri-plugin-fs` | 2.5.2 | Apache-2.0 OR MIT | <https://crates.io/crates/tauri-plugin-fs/2.5.2> |
| `tauri-plugin-opener` | 2.5.5 | Apache-2.0 OR MIT | <https://crates.io/crates/tauri-plugin-opener/2.5.5> |
| `tauri-plugin-updater` | 2.12.0 | Apache-2.0 OR MIT | <https://crates.io/crates/tauri-plugin-updater/2.12.0> |
| `tauri-runtime` | 2.11.3 | Apache-2.0 OR MIT | <https://crates.io/crates/tauri-runtime/2.11.3> |
| `tauri-runtime-wry` | 2.11.4 | Apache-2.0 OR MIT | <https://crates.io/crates/tauri-runtime-wry/2.11.4> |
| `tauri-utils` | 2.9.3 | Apache-2.0 OR MIT | <https://crates.io/crates/tauri-utils/2.9.3> |
| `tempfile` | 3.27.0 | MIT OR Apache-2.0 | <https://crates.io/crates/tempfile/3.27.0> |
| `tendril` | 0.5.0 | MIT OR Apache-2.0 | <https://crates.io/crates/tendril/0.5.0> |
| `thiserror` | 1.0.69 | MIT OR Apache-2.0 | <https://crates.io/crates/thiserror/1.0.69> |
| `thiserror` | 2.0.18 | MIT OR Apache-2.0 | <https://crates.io/crates/thiserror/2.0.18> |
| `thiserror-impl` | 1.0.69 | MIT OR Apache-2.0 | <https://crates.io/crates/thiserror-impl/1.0.69> |
| `thiserror-impl` | 2.0.18 | MIT OR Apache-2.0 | <https://crates.io/crates/thiserror-impl/2.0.18> |
| `time` | 0.3.53 | MIT OR Apache-2.0 | <https://crates.io/crates/time/0.3.53> |
| `time-core` | 0.1.9 | MIT OR Apache-2.0 | <https://crates.io/crates/time-core/0.1.9> |
| `time-macros` | 0.2.31 | MIT OR Apache-2.0 | <https://crates.io/crates/time-macros/0.2.31> |
| `tinystr` | 0.8.3 | Unicode-3.0 | <https://crates.io/crates/tinystr/0.8.3> |
| `tinyvec` | 1.11.0 | Zlib OR Apache-2.0 OR MIT | <https://crates.io/crates/tinyvec/1.11.0> |
| `tinyvec_macros` | 0.1.1 | MIT OR Apache-2.0 OR Zlib | <https://crates.io/crates/tinyvec_macros/0.1.1> |
| `tokio` | 1.53.1 | MIT | <https://crates.io/crates/tokio/1.53.1> |
| `tokio-macros` | 2.7.0 | MIT | <https://crates.io/crates/tokio-macros/2.7.0> |
| `tokio-rustls` | 0.26.4 | MIT OR Apache-2.0 | <https://crates.io/crates/tokio-rustls/0.26.4> |
| `tokio-util` | 0.7.18 | MIT | <https://crates.io/crates/tokio-util/0.7.18> |
| `toml` | 1.1.2+spec-1.1.0 | MIT OR Apache-2.0 | <https://crates.io/crates/toml/1.1.2+spec-1.1.0> |
| `toml_datetime` | 0.6.3 | MIT OR Apache-2.0 | <https://crates.io/crates/toml_datetime/0.6.3> |
| `toml_datetime` | 1.1.1+spec-1.1.0 | MIT OR Apache-2.0 | <https://crates.io/crates/toml_datetime/1.1.1+spec-1.1.0> |
| `toml_edit` | 0.19.15 | MIT OR Apache-2.0 | <https://crates.io/crates/toml_edit/0.19.15> |
| `toml_edit` | 0.20.2 | MIT OR Apache-2.0 | <https://crates.io/crates/toml_edit/0.20.2> |
| `toml_edit` | 0.25.12+spec-1.1.0 | MIT OR Apache-2.0 | <https://crates.io/crates/toml_edit/0.25.12+spec-1.1.0> |
| `toml_parser` | 1.1.2+spec-1.1.0 | MIT OR Apache-2.0 | <https://crates.io/crates/toml_parser/1.1.2+spec-1.1.0> |
| `toml_writer` | 1.1.1+spec-1.1.0 | MIT OR Apache-2.0 | <https://crates.io/crates/toml_writer/1.1.1+spec-1.1.0> |
| `tower` | 0.5.3 | MIT | <https://crates.io/crates/tower/0.5.3> |
| `tower-http` | 0.6.11 | MIT | <https://crates.io/crates/tower-http/0.6.11> |
| `tower-layer` | 0.3.3 | MIT | <https://crates.io/crates/tower-layer/0.3.3> |
| `tower-service` | 0.3.3 | MIT | <https://crates.io/crates/tower-service/0.3.3> |
| `tracing` | 0.1.44 | MIT | <https://crates.io/crates/tracing/0.1.44> |
| `tracing-attributes` | 0.1.31 | MIT | <https://crates.io/crates/tracing-attributes/0.1.31> |
| `tracing-core` | 0.1.36 | MIT | <https://crates.io/crates/tracing-core/0.1.36> |
| `tray-icon` | 0.24.1 | MIT OR Apache-2.0 | <https://crates.io/crates/tray-icon/0.24.1> |
| `try-lock` | 0.2.5 | MIT | <https://crates.io/crates/try-lock/0.2.5> |
| `typeid` | 1.0.3 | MIT OR Apache-2.0 | <https://crates.io/crates/typeid/1.0.3> |
| `typenum` | 1.20.1 | MIT OR Apache-2.0 | <https://crates.io/crates/typenum/1.20.1> |
| `uds_windows` | 1.2.1 | MIT | <https://crates.io/crates/uds_windows/1.2.1> |
| `unic-char-property` | 0.9.0 | MIT/Apache-2.0 | <https://crates.io/crates/unic-char-property/0.9.0> |
| `unic-char-range` | 0.9.0 | MIT/Apache-2.0 | <https://crates.io/crates/unic-char-range/0.9.0> |
| `unic-common` | 0.9.0 | MIT/Apache-2.0 | <https://crates.io/crates/unic-common/0.9.0> |
| `unic-ucd-ident` | 0.9.0 | MIT/Apache-2.0 | <https://crates.io/crates/unic-ucd-ident/0.9.0> |
| `unic-ucd-version` | 0.9.0 | MIT/Apache-2.0 | <https://crates.io/crates/unic-ucd-version/0.9.0> |
| `unicode-ident` | 1.0.24 | (MIT OR Apache-2.0) AND Unicode-3.0 | <https://crates.io/crates/unicode-ident/1.0.24> |
| `unicode-segmentation` | 1.13.3 | MIT OR Apache-2.0 | <https://crates.io/crates/unicode-segmentation/1.13.3> |
| `untrusted` | 0.9.0 | ISC | <https://crates.io/crates/untrusted/0.9.0> |
| `url` | 2.5.8 | MIT OR Apache-2.0 | <https://crates.io/crates/url/2.5.8> |
| `urlpattern` | 0.3.0 | MIT | <https://crates.io/crates/urlpattern/0.3.0> |
| `utf-8` | 0.7.6 | MIT OR Apache-2.0 | <https://crates.io/crates/utf-8/0.7.6> |
| `utf8_iter` | 1.0.4 | Apache-2.0 OR MIT | <https://crates.io/crates/utf8_iter/1.0.4> |
| `uuid` | 1.23.4 | Apache-2.0 OR MIT | <https://crates.io/crates/uuid/1.23.4> |
| `walkdir` | 2.5.0 | Unlicense/MIT | <https://crates.io/crates/walkdir/2.5.0> |
| `want` | 0.3.1 | MIT | <https://crates.io/crates/want/0.3.1> |
| `wasi` | 0.11.1+wasi-snapshot-preview1 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | <https://crates.io/crates/wasi/0.11.1+wasi-snapshot-preview1> |
| `wasip2` | 1.0.4+wasi-0.2.12 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | <https://crates.io/crates/wasip2/1.0.4+wasi-0.2.12> |
| `wasm-bindgen` | 0.2.126 | MIT OR Apache-2.0 | <https://crates.io/crates/wasm-bindgen/0.2.126> |
| `wasm-bindgen-futures` | 0.4.76 | MIT OR Apache-2.0 | <https://crates.io/crates/wasm-bindgen-futures/0.4.76> |
| `wasm-bindgen-macro` | 0.2.126 | MIT OR Apache-2.0 | <https://crates.io/crates/wasm-bindgen-macro/0.2.126> |
| `wasm-bindgen-macro-support` | 0.2.126 | MIT OR Apache-2.0 | <https://crates.io/crates/wasm-bindgen-macro-support/0.2.126> |
| `wasm-bindgen-shared` | 0.2.126 | MIT OR Apache-2.0 | <https://crates.io/crates/wasm-bindgen-shared/0.2.126> |
| `wasm-streams` | 0.4.2 | MIT OR Apache-2.0 | <https://crates.io/crates/wasm-streams/0.4.2> |
| `wasm-streams` | 0.5.0 | MIT OR Apache-2.0 | <https://crates.io/crates/wasm-streams/0.5.0> |
| `web_atoms` | 0.2.5 | MIT OR Apache-2.0 | <https://crates.io/crates/web_atoms/0.2.5> |
| `web-sys` | 0.3.103 | MIT OR Apache-2.0 | <https://crates.io/crates/web-sys/0.3.103> |
| `web-time` | 1.1.0 | MIT OR Apache-2.0 | <https://crates.io/crates/web-time/1.1.0> |
| `webkit2gtk` | 2.0.2 | MIT | <https://crates.io/crates/webkit2gtk/2.0.2> |
| `webkit2gtk-sys` | 2.0.2 | MIT | <https://crates.io/crates/webkit2gtk-sys/2.0.2> |
| `webpki-root-certs` | 1.0.9 | CDLA-Permissive-2.0 | <https://crates.io/crates/webpki-root-certs/1.0.9> |
| `webpki-roots` | 1.0.8 | CDLA-Permissive-2.0 | <https://crates.io/crates/webpki-roots/1.0.8> |
| `webview2-com` | 0.38.2 | MIT | <https://crates.io/crates/webview2-com/0.38.2> |
| `webview2-com-macros` | 0.8.1 | MIT | <https://crates.io/crates/webview2-com-macros/0.8.1> |
| `webview2-com-sys` | 0.38.2 | MIT | <https://crates.io/crates/webview2-com-sys/0.38.2> |
| `winapi` | 0.3.9 | MIT/Apache-2.0 | <https://crates.io/crates/winapi/0.3.9> |
| `winapi-i686-pc-windows-gnu` | 0.4.0 | MIT/Apache-2.0 | <https://crates.io/crates/winapi-i686-pc-windows-gnu/0.4.0> |
| `winapi-util` | 0.1.11 | Unlicense OR MIT | <https://crates.io/crates/winapi-util/0.1.11> |
| `winapi-x86_64-pc-windows-gnu` | 0.4.0 | MIT/Apache-2.0 | <https://crates.io/crates/winapi-x86_64-pc-windows-gnu/0.4.0> |
| `window-vibrancy` | 0.6.0 | Apache-2.0 OR MIT | <https://crates.io/crates/window-vibrancy/0.6.0> |
| `windows` | 0.61.3 | MIT OR Apache-2.0 | <https://crates.io/crates/windows/0.61.3> |
| `windows_aarch64_gnullvm` | 0.42.2 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_aarch64_gnullvm/0.42.2> |
| `windows_aarch64_gnullvm` | 0.52.6 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_aarch64_gnullvm/0.52.6> |
| `windows_aarch64_gnullvm` | 0.53.1 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_aarch64_gnullvm/0.53.1> |
| `windows_aarch64_msvc` | 0.42.2 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_aarch64_msvc/0.42.2> |
| `windows_aarch64_msvc` | 0.52.6 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_aarch64_msvc/0.52.6> |
| `windows_aarch64_msvc` | 0.53.1 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_aarch64_msvc/0.53.1> |
| `windows_i686_gnu` | 0.42.2 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_i686_gnu/0.42.2> |
| `windows_i686_gnu` | 0.52.6 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_i686_gnu/0.52.6> |
| `windows_i686_gnu` | 0.53.1 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_i686_gnu/0.53.1> |
| `windows_i686_gnullvm` | 0.52.6 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_i686_gnullvm/0.52.6> |
| `windows_i686_gnullvm` | 0.53.1 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_i686_gnullvm/0.53.1> |
| `windows_i686_msvc` | 0.42.2 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_i686_msvc/0.42.2> |
| `windows_i686_msvc` | 0.52.6 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_i686_msvc/0.52.6> |
| `windows_i686_msvc` | 0.53.1 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_i686_msvc/0.53.1> |
| `windows_x86_64_gnu` | 0.42.2 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_x86_64_gnu/0.42.2> |
| `windows_x86_64_gnu` | 0.52.6 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_x86_64_gnu/0.52.6> |
| `windows_x86_64_gnu` | 0.53.1 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_x86_64_gnu/0.53.1> |
| `windows_x86_64_gnullvm` | 0.42.2 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_x86_64_gnullvm/0.42.2> |
| `windows_x86_64_gnullvm` | 0.52.6 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_x86_64_gnullvm/0.52.6> |
| `windows_x86_64_gnullvm` | 0.53.1 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_x86_64_gnullvm/0.53.1> |
| `windows_x86_64_msvc` | 0.42.2 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_x86_64_msvc/0.42.2> |
| `windows_x86_64_msvc` | 0.52.6 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_x86_64_msvc/0.52.6> |
| `windows_x86_64_msvc` | 0.53.1 | MIT OR Apache-2.0 | <https://crates.io/crates/windows_x86_64_msvc/0.53.1> |
| `windows-collections` | 0.2.0 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-collections/0.2.0> |
| `windows-core` | 0.61.2 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-core/0.61.2> |
| `windows-core` | 0.62.2 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-core/0.62.2> |
| `windows-future` | 0.2.1 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-future/0.2.1> |
| `windows-implement` | 0.60.2 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-implement/0.60.2> |
| `windows-interface` | 0.59.3 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-interface/0.59.3> |
| `windows-link` | 0.1.3 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-link/0.1.3> |
| `windows-link` | 0.2.1 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-link/0.2.1> |
| `windows-numerics` | 0.2.0 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-numerics/0.2.0> |
| `windows-registry` | 0.6.1 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-registry/0.6.1> |
| `windows-result` | 0.3.4 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-result/0.3.4> |
| `windows-result` | 0.4.1 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-result/0.4.1> |
| `windows-strings` | 0.4.2 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-strings/0.4.2> |
| `windows-strings` | 0.5.1 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-strings/0.5.1> |
| `windows-sys` | 0.45.0 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-sys/0.45.0> |
| `windows-sys` | 0.52.0 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-sys/0.52.0> |
| `windows-sys` | 0.59.0 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-sys/0.59.0> |
| `windows-sys` | 0.60.2 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-sys/0.60.2> |
| `windows-sys` | 0.61.2 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-sys/0.61.2> |
| `windows-targets` | 0.42.2 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-targets/0.42.2> |
| `windows-targets` | 0.52.6 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-targets/0.52.6> |
| `windows-targets` | 0.53.5 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-targets/0.53.5> |
| `windows-threading` | 0.1.0 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-threading/0.1.0> |
| `windows-version` | 0.1.7 | MIT OR Apache-2.0 | <https://crates.io/crates/windows-version/0.1.7> |
| `winnow` | 0.5.40 | MIT | <https://crates.io/crates/winnow/0.5.40> |
| `winnow` | 1.0.3 | MIT | <https://crates.io/crates/winnow/1.0.3> |
| `wit-bindgen` | 0.57.1 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | <https://crates.io/crates/wit-bindgen/0.57.1> |
| `writeable` | 0.6.3 | Unicode-3.0 | <https://crates.io/crates/writeable/0.6.3> |
| `wry` | 0.55.1 | Apache-2.0 OR MIT | <https://crates.io/crates/wry/0.55.1> |
| `x11` | 2.21.0 | MIT | <https://crates.io/crates/x11/2.21.0> |
| `x11-dl` | 2.21.0 | MIT | <https://crates.io/crates/x11-dl/2.21.0> |
| `xattr` | 1.6.1 | MIT OR Apache-2.0 | <https://crates.io/crates/xattr/1.6.1> |
| `yoke` | 0.8.3 | Unicode-3.0 | <https://crates.io/crates/yoke/0.8.3> |
| `yoke-derive` | 0.8.2 | Unicode-3.0 | <https://crates.io/crates/yoke-derive/0.8.2> |
| `zbus` | 5.19.0 | MIT | <https://crates.io/crates/zbus/5.19.0> |
| `zbus_macros` | 5.19.0 | MIT | <https://crates.io/crates/zbus_macros/5.19.0> |
| `zbus_names` | 4.3.4 | MIT | <https://crates.io/crates/zbus_names/4.3.4> |
| `zcheapstr` | 1.1.0 | MIT | <https://crates.io/crates/zcheapstr/1.1.0> |
| `zerofrom` | 0.1.8 | Unicode-3.0 | <https://crates.io/crates/zerofrom/0.1.8> |
| `zerofrom-derive` | 0.1.7 | Unicode-3.0 | <https://crates.io/crates/zerofrom-derive/0.1.7> |
| `zeroize` | 1.9.0 | Apache-2.0 OR MIT | <https://crates.io/crates/zeroize/1.9.0> |
| `zerotrie` | 0.2.4 | Unicode-3.0 | <https://crates.io/crates/zerotrie/0.2.4> |
| `zerovec` | 0.11.6 | Unicode-3.0 | <https://crates.io/crates/zerovec/0.11.6> |
| `zerovec-derive` | 0.11.3 | Unicode-3.0 | <https://crates.io/crates/zerovec-derive/0.11.3> |
| `zip` | 4.6.1 | MIT | <https://crates.io/crates/zip/4.6.1> |
| `zmij` | 1.0.21 | MIT | <https://crates.io/crates/zmij/1.0.21> |
| `zvariant` | 5.15.0 | MIT | <https://crates.io/crates/zvariant/5.15.0> |
| `zvariant_derive` | 5.15.0 | MIT | <https://crates.io/crates/zvariant_derive/5.15.0> |
| `zvariant_utils` | 4.2.0 | MIT | <https://crates.io/crates/zvariant_utils/4.2.0> |

## Cargo build-time dependencies (`src-tauri/`)

Crates used to produce the binary (proc-macros, code generation, build scripts). Their code is
generally not redistributed, but they are listed for completeness. Dev-dependencies are excluded.

| Package | Version | License | Source |
| --- | --- | --- | --- |
| `autocfg` | 1.5.1 | Apache-2.0 OR MIT | <https://crates.io/crates/autocfg/1.5.1> |
| `cargo_toml` | 0.22.3 | Apache-2.0 OR MIT | <https://crates.io/crates/cargo_toml/0.22.3> |
| `cc` | 1.2.66 | MIT OR Apache-2.0 | <https://crates.io/crates/cc/1.2.66> |
| `cfg_aliases` | 0.2.1 | MIT | <https://crates.io/crates/cfg_aliases/0.2.1> |
| `cfg-expr` | 0.15.8 | MIT OR Apache-2.0 | <https://crates.io/crates/cfg-expr/0.15.8> |
| `embed-resource` | 3.0.11 | MIT | <https://crates.io/crates/embed-resource/3.0.11> |
| `find-msvc-tools` | 0.1.9 | MIT OR Apache-2.0 | <https://crates.io/crates/find-msvc-tools/0.1.9> |
| `phf_codegen` | 0.13.1 | MIT | <https://crates.io/crates/phf_codegen/0.13.1> |
| `pkg-config` | 0.3.33 | MIT OR Apache-2.0 | <https://crates.io/crates/pkg-config/0.3.33> |
| `rustc_version` | 0.4.1 | MIT OR Apache-2.0 | <https://crates.io/crates/rustc_version/0.4.1> |
| `shlex` | 2.0.1 | MIT OR Apache-2.0 | <https://crates.io/crates/shlex/2.0.1> |
| `string_cache_codegen` | 0.6.1 | MIT OR Apache-2.0 | <https://crates.io/crates/string_cache_codegen/0.6.1> |
| `system-deps` | 6.2.2 | MIT OR Apache-2.0 | <https://crates.io/crates/system-deps/6.2.2> |
| `target-lexicon` | 0.12.16 | Apache-2.0 WITH LLVM-exception | <https://crates.io/crates/target-lexicon/0.12.16> |
| `tauri-build` | 2.6.3 | Apache-2.0 OR MIT | <https://crates.io/crates/tauri-build/2.6.3> |
| `tauri-plugin` | 2.6.3 | Apache-2.0 OR MIT | <https://crates.io/crates/tauri-plugin/2.6.3> |
| `tauri-winres` | 0.3.6 | MIT | <https://crates.io/crates/tauri-winres/0.3.6> |
| `toml` | 0.8.2 | MIT OR Apache-2.0 | <https://crates.io/crates/toml/0.8.2> |
| `toml` | 0.9.12+spec-1.1.0 | MIT OR Apache-2.0 | <https://crates.io/crates/toml/0.9.12+spec-1.1.0> |
| `toml_datetime` | 0.7.5+spec-1.1.0 | MIT OR Apache-2.0 | <https://crates.io/crates/toml_datetime/0.7.5+spec-1.1.0> |
| `vcpkg` | 0.2.15 | MIT/Apache-2.0 | <https://crates.io/crates/vcpkg/0.2.15> |
| `version_check` | 0.9.5 | MIT/Apache-2.0 | <https://crates.io/crates/version_check/0.9.5> |
| `version-compare` | 0.2.1 | MIT | <https://crates.io/crates/version-compare/0.2.1> |
| `vswhom` | 0.1.0 | MIT | <https://crates.io/crates/vswhom/0.1.0> |
| `vswhom-sys` | 0.1.3 | MIT | <https://crates.io/crates/vswhom-sys/0.1.3> |
| `winnow` | 0.7.15 | MIT | <https://crates.io/crates/winnow/0.7.15> |
| `winreg` | 0.55.0 | MIT | <https://crates.io/crates/winreg/0.55.0> |
