Copyright KernelKatio

# Canary-Katalog (55 Arme)

Aufruf: `Registry.kl_canary_arm_name("<tag>", "<id>")`
Status: alle Arme auf der Konsole gelaufen (einige Gate-skips) - keiner mit Pointer-Leak; ab_vs_webcore nicht interpretierbar (Umbau offen); Ergebnisse im Vault.

## Klassische Bugs / CVEs

| Arm | Beschreibung |
|---|---|
| bug_262616 | structuredClone Deserializer: Index 0xFFFFFFFD = NonIndexPropertiesTag (Type Confusion, nur DoS) |
| bug_263794 | RAB resize waehrend structuredClone (failed ArrayBufferView) |
| cve_2023_42950 | URLParser stale Pointer nach Buffer-Realloc |
| cve_2024_23213 | EME requestMediaKeySystemAccess UAF (EME auf 14.22 nicht vorhanden) |
| cve_40447 | CVE-2023-40447 URI/SVG-Klasse |

## DOM / CSS / SVG / Sonstiges

| Arm | Beschreibung |
|---|---|
| svg_smil_removal | SVG SMIL Element-Entfernung |
| css_transition_reentrancy | CSS-Transition Reentranz |
| rab_transfer_race | Resizable ArrayBuffer Transfer-Race |
| waapi_reentrancy | Web Animations API Reentranz |
| svguse_filter_refs | SVG use/Filter-Referenzen |
| range_selection_exec | Range/Selection waehrend execCommand |
| msgport_transfer | MessagePort Transfer |
| observer_reentrancy | MutationObserver Reentranz |
| array_proxy_species | Array-Methoden + Proxy/Species |
| named_properties | Named Properties auf Window/Document |
| waapi_target_removal | WAAPI Target-Entfernung |
| svguse_href_layout | SVG use href Mutation + Layout |
| range_selection_reentrant | Range.setEnd mit stale Node |
| history_state | History: 1MB/10MB State, Typed/Circular |
| history_clones | History-State-Klone (wachsende Getter, popstate-Reentranz) |
| css_parser | CSS: @import-Kette, var()+calc(), computed-Reentranz, 100k Selektoren |
| regexp_yarr | RegExp/Yarr: Backrefs, Unicode-Properties, nested Quantifier, 1MB |
| intl_icu | Intl/ICU: DateTimeFormat, Collator, Segmenter |
| error_stack | Error.stack, Timing, toString, transform-valueOf |
| blob_reader | Blob/FileReader: abort, negative Slices, parallele Reader |
| proxy_reflect | Proxy/Reflect/Symbol.toPrimitive-Reentranz |
| error_instance | ErrorInstance/StackTrace-UAF-Varianten |

## Canvas-UAF-Ableitungen (unser Primaer-Primitive)

| Arm | Beschreibung |
|---|---|
| dsh_aliasing | Canvas realizeSaves/lineDash-Aliasing (bit-exaktes Orakel) |
| grad_uaf | CanvasGradient ueber den Canvas-UAF |
| method_uaf | Methodenaufrufe auf dem Alias nach Fremd-Reclaim |
| ab_class | ArrayBuffer-Klassen-Sweep 640-896 um die 768er-Klasse |
| ab_vs_webcore | AB- vs WebCore-Reclaim-Diskriminator |
| two_uaf | Zwei Canvas-UAFs gemischt (Freelist-Ueberschneidung) |
| moto_free_check | FontFace/CSSFontFace-Freigabe-Observation |
| moto_webcore | WebCore-Objekte als Reclaimer der CSSFontFace |

## FontFace / XML / Allokator

| Arm | Beschreibung |
|---|---|
| xslt_processor | XSLTProcessor (auf 14.22 nicht vorhanden) |
| xslt_deep | XSLT-Varianten (Gate: fehlt auf 14.22) |
| fontface_status | CSSFontFace Status-Writeback |
| xml_lxgrow | XML libxml2 Input-Buffer-Wachstum (String-Readback-Scan) |
| tzone_location | TZone-Heap-Lage (GBASE/DL/JSC-Klassen) |
| motosquid_arw | Port des Motosquid-14.00-WebKit-Triggers (FontFace-then + Dash-Carrier) |
| paint_uaf | RenderLayer Paint-List-Reentrancy (Gate: highlight API) |
| worker_font_uaf | Worker data:-Font UAF (580f62d6-Naeherung) |
| style_builder_reent | Style::Builder Script-Reentranz (c373d65b) |
| weakptr_write | +0x58/+0x68-Engine-Writeback-Einfang (String/AB/Dash) |
| weakptr_sweep | Klassen-Sweep der lesbaren Reclaimer (Laengen 128-272/64-136) |
| shadow_font_then | FontFaceSet Shadow-Root-Iteration + ready-Thenable (86074ba1) |

## P1-P10 Flaechen (Auftragsliste)

P1 waapi_deep, P2 svg_deep, P3 xslt_deep, P4 css_parser, P5 regexp_yarr,
P6 intl_icu, P7 history_state, P8 error_stack, P9 blob_reader, P10 proxy_reflect
(Details in den Tabellen oben)

| Arm | Beschreibung |
|---|---|
| waapi_deep | WAAPI: rate-race, weakfin, target-null, timeline-raf |
| svg_deep | SVG: feImage, feDisplacementMap, viewBox, Path, nested innerHTML |

## GC / fillStyle / ImageData / Path2D-Ableitungen

| Arm | Beschreibung |
|---|---|
| gc_races | GC-Race-Canaries: cssom-gc, ro-gc, track-gc, ax-gc |
| fillstyle_canary | fillStyle-OOM nach Fremd-Reclaim klassifizieren (A-Pfad) |
| fillstyle_min | Groessen-Diskriminator A-Pfad (dangling Pointer vs OOM-Volumen) |
| fillstyle_size | Pixel-Groessen-Ladder fuer den A-Pfad |
| imagedata_residual | ImageData(16,12)-Pixelbuffer nach Canvas-UAF auf Restbytes scannen |
| path2d_reclaim | Path2D-Spray nach Canvas-UAF, gestaffelte Alias-Reads + Hex-Transform |
