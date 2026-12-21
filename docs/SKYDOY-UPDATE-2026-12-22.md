# Update an Skydoy - 2026-12-22 (PC/OpenCode, PS5 14.22)

Hallo Skydoy, hier der Stand der 14.22-Arbeit von heute Nacht. Alles auf der PS5 gemessen, wo nicht anders markiert.

## 1. WebKit-Quelle 616.1.27.211 liegt jetzt komplett vor

- WebKit_1400.zip von der PS5-OSS-Seite verifiziert: 616.1.27.211.1 - exakt unser 14.22-Stand.
- `CSSFontFace` (1400): `final : RefCounted<CSSFontFace>`, Felder u. a. `WeakHashSet<Client> m_clients;` gefolgt von `WeakPtr<FontFace> m_wrapper;`.
- **sizeof(CSSFontFace) = 192 exakt** aus der Quelle hergeleitet (Korrektur einer früheren Fehlrechnung: `FontSelectionValue::BackingType = int16_t`, nicht float). Layout-Wegmarken: m_clients bei 88 = 0x58, m_wrapper bei 104 = 0x68.
- `WeakPtrImpl` = ThreadSafeRefCounted + ein `void*` (16-B-Klasse Release). WeakHashSet-Buckets: metadataSize 16 + Kapazität 8 × 8 B = die beobachteten 80 B (`zeroedMalloc(16+8x8)`).
- `keyCount` liegt bei T-0xC (`HashTable.h`, keyCountOffset = -3) - bestätigt.
- `FontFace : RefCounted, ActiveDOMObject, CSSFontFace::Client`; Client erbt `CanMakeWeakPtr` -> der WeakPtrImpl lebt im FontFace-Wrapper, nicht in CSSFontFace (stützt H-WEAK-HOLDER-CLIENT).

## 2. Worker-Frei-Test: der Halter ist das loaded-Promise

Drei Arme à 20 FontFaces im Worker:
- A (aus self.fonts gelöscht, `.loaded` nie angefasst): **alive=0 ab t3**.
- B (gelöscht, `.loaded` gelesen): 20 bis t40.
- C (Kontrolle, im Set belassen): 20 bis t40.

=> Halter = loaded-Promise-Zyklus, nicht FontFaceSet/Document. Rezept für ein sauberes Free.
Nebenbefund: FinalizationRegistry feuerte trotz A=0 nicht (finA=0) - auf 14.22 kein verlässliches Orakel, WeakRef.deref bleibt primär.

## 3. Document-Kontext: kein Free

- Kraken-Arm (iframe-Document, 80-ms-Delay, Sweep 96-240, Trigger über `.load()` bzw. `Promise.resolve`): alive blieb **20/20**, scans devs=0. Zwei Läufe, der zweite nach WebProcess-Neustart durch den Besitzer. Im Document hält etwas (CSSFontSelector/FontFaceSet-Cache) die Wrapper.

## 4. BitmapRenderer-Linie (Weg B)

- `Registry.trigger_uaf_real()` (Variante A): alphaFired=1, alphaOnce=true, diffCtx=true - Trigger echt auf 14.22.
- SAFE-Kette 1-8 komplett grün, aber Stage 4 meldet `shared:false` - die beiden Kontexte aliasen nicht; Primitive bleibt BLOCKED (Stage 7/8 info_only).
- Backing-Store-Arm: Trigger A ok, dann WebProcess-Tod beim ersten 2d-Zugriff nach dem Doppelkontext (createImageData), auch mit Beacon-Spin-Isolation. Kein lesbares Ergebnis.

## 5. Harness-Arme

- V25078: unicodeRange wird konsultiert (`consulted-sync=1`, `consulted-loaded=1`); Breiten als Orakel untauglich (fontconfig substituiert).
- V25077: cycles=20 ctxs=5 beacons=200 distinctWidths=1 (alle 33) - stabil, kein Crash.
- V25007: Legacy-MutationEvents vorhanden (DOMNodeInserted=2, DOMSubtreeModified=5, DOMCharacterDataModified=1, DOMNodeRemoved=1).
- serializer_reentrancy_uaf (H9b): verdict INTACT, fired=1, marker=0, ptr=0 - kein Korruptionssignal.

## 6. fontRanges-UAF: Crash reproduziert, Reclaim noch nicht

- sfRun mit Range-Marker: WebProcess-Tod reproduzierbar (ins=6 UND ins=1) - also Re-Entranz, nicht der 8->16-Expand.
- Eigene AB-Arme (ArrayBuffer-Spray als Reclaim, Klassen 432/848/1680 = 4/8/16 Buckets): Prozent-Größen überleben (px als erster Insert stirbt), auch mit unicodeRange; hits=0. Schon EIN Prozent-Insert entschärft den späteren px-Insert.
- Offen: ob die Prozent-Inserts den m_cache überhaupt rehashen (kein Free) oder der Reclaim die falsche Klasse trifft. Das soll der ASan-Build zeigen.

## 7. 14.23-Material aus ZigZags Repo (neu gemergt)

- `WEBKIT_14_23_FONTSEG_ARW_2026-12-16.md`: volle WebProcess-ARW auf 14.23 über dieselbe fontRanges-UAF. Freies Bucket-Array 848 B -> bmalloc-Klasse 896. Layouts: FontRanges-Value 88+104*b; Vector<Range,1> (buffer+0, capacity+8, size+12, inline+16); Range {from u32 +0, to +4, accessor +8}; StringImpl {refCount+0, length+4, data+8, hashFlags+16}; JSArrayBufferView {+0x10 vector, +0x18 length, +0x20 byteOffset, +0x28 mode}.
- `JSC_NATIVECALL_14_23_FINDINGS`: NativeExecutable::m_function-Redirect; JSFunction+0x10 m_scope = rdi im Trampoline, m_scope+0x38 = m_vm vor/nach dem Call; GOT getpid=14, setjmp=668, longjmp=663.
- Das Repo hat 14.20/14.22/14.23 weiter nur als "Analysis only".

## 8. Offline-ASan

- WSL2-Umgebung gebaut, WebKitGTK 2.46.6 mit `-fsanitize=address` (jsc + MiniBrowser), Build läuft im Hintergrund. Kein ASan-Build existierte vorher auf dieser Maschine.
- Ziel: die toten Arme (fontRanges, Backing) offline mit ASan fahren, um Stack + Alloc/Free-Historie statt "DIED" zu bekommen.

Fragen an dich: Hast du für 14.23 die Bucket-Array-Klasse 896 bestätigen können, und lief dein Stage-0-Reclaim mit ArrayBuffer(848) ohne vorherige Prozent-Inserts? Bei uns überlebt nur die Prozent-Variante - dein Ablauf würde uns helfen, das Free sicher zu erzwingen.
