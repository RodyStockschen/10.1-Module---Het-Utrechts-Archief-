// Maakt de geluidsband voor de grachtenvideo (1929) uit echte opnames van de BBC
// Sound Effects-bank: water (open en onder bruggen), wind, Nederlands publiek op de
// bruggen, een markt, trams (een tram uit 1904 op 1:17) en een fietsbel uit 1936.
// Gebruik: sh opnames.sh, dan swiftc -O geluid.swift -o geluid && ./geluid <duur in sec> <uit.m4a>
import AVFoundation
import Foundation

let fs = 44100.0
let duur = Double(CommandLine.arguments[1])!
let uitPad = CommandLine.arguments[2]
let n = Int(duur * fs)

var L = [Float](repeating: 0, count: n)
var R = [Float](repeating: 0, count: n)

struct Filter {
    var b0 = 0.0, b1 = 0.0, b2 = 0.0, a1 = 0.0, a2 = 0.0
    var x1 = 0.0, x2 = 0.0, y1 = 0.0, y2 = 0.0
    init(laagdoorlaat f: Double) {
        let w0 = 2 * Double.pi * min(f, fs * 0.45) / fs
        let alpha = sin(w0) / (2 * 0.707), c = cos(w0), a0 = 1 + alpha
        b0 = (1 - c) / 2 / a0; b1 = (1 - c) / a0; b2 = b0
        a1 = -2 * c / a0; a2 = (1 - alpha) / a0
    }
    mutating func stap(_ x: Double) -> Double {
        let y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2 = x1; x1 = x; y2 = y1; y1 = y
        return y
    }
}

func glad(_ x: Double) -> Double { let t = max(0, min(1, x)); return t * t * (3 - 2 * t) }
// 0 buiten [van, tot], 1 erbinnen, met een zachte overgang van `ramp` seconden
func venster(_ t: Double, _ van: Double, _ tot: Double, _ ramp: Double) -> Double {
    glad((t - van + ramp) / ramp) * glad((tot + ramp - t) / ramp)
}

// momenten waarop de boot onder een brug vaart (gezien in de beelden)
let onderBrug: [(Double, Double)] = [(1.5, 9.5), (52.0, 58.0), (103.0, 108.0), (124.0, 134.0), (154.0, duur + 5)]
func brugFactor(_ t: Double) -> Double {
    var m = 0.0
    for (van, tot) in onderBrug { m = max(m, venster(t, van, tot, 1.2)) }
    return m
}

// een opname uit de map opnames/ (stereo, 44,1 kHz)
struct Opname { let l: [Float]; let r: [Float] }
func laad(_ naam: String) -> Opname {
    let bestand = try! AVAudioFile(forReading: URL(fileURLWithPath: "opnames/\(naam).mp3"))
    let buf = AVAudioPCMBuffer(pcmFormat: bestand.processingFormat, frameCapacity: AVAudioFrameCount(bestand.length))!
    try! bestand.read(into: buf)
    let aantal = Int(buf.frameLength)
    let l = Array(UnsafeBufferPointer(start: buf.floatChannelData![0], count: aantal))
    let r = bestand.processingFormat.channelCount > 1
        ? Array(UnsafeBufferPointer(start: buf.floatChannelData![1], count: aantal)) : l
    return Opname(l: l, r: r)
}

// Legt een stuk opname in de geluidsband.
// - bron: vanaf welke seconde in de opname, op: vanaf welke seconde in de video, lengte in seconden
// - doelDb: hoe hard dit stuk gemiddeld moet klinken (zo maakt het niet uit hoe hard de opname zelf is)
// - helder: alles boven deze toonhoogte wordt gedempt (lager = verder weg)
// - plafondDb: harde uitschieters (een plons, een schreeuw) worden tot hier afgevlakt
// - extra: per moment in de video een extra factor (bijvoorbeeld zachter onder een brug)
func leg(_ o: Opname, bron: Double, op: Double, lengte: Double, doelDb: Double,
         vervaag: Double = 1.5, helder: Double = 20000, plafondDb: Double = -12,
         extra: (Double) -> Double = { _ in 1 }) {
    let b = Int(bron * fs)
    let aantal = min(Int(lengte * fs), o.l.count - b)
    var som = 0.0
    for k in 0..<aantal { let x = Double(o.l[b + k] + o.r[b + k]) / 2; som += x * x }
    let nu = 10 * log10(som / Double(aantal) + 1e-12)
    let versterking = pow(10, (doelDb - nu) / 20)
    var lpL = Filter(laagdoorlaat: helder), lpR = Filter(laagdoorlaat: helder)
    let start = Int(op * fs)
    let plafond = pow(10, plafondDb / 20)
    let loslaten = exp(-1 / (0.25 * fs)) // na een piek komt het volume in 0,25 s terug
    var omhulling = 0.0, demping = 1.0
    for k in 0..<aantal where start + k >= 0 && start + k < n {
        let t = op + Double(k) / fs
        let rand = glad(Double(k) / fs / vervaag) * glad(Double(aantal - k) / fs / vervaag)
        let g = versterking * rand * extra(t)
        let l = lpL.stap(Double(o.l[b + k])) * g, r = lpR.stap(Double(o.r[b + k])) * g
        omhulling = max(max(abs(l), abs(r)), omhulling * loslaten)
        let nodig = omhulling > plafond ? plafond / omhulling : 1
        demping = nodig < demping ? nodig : demping + (nodig - demping) * 0.0005
        L[start + k] += Float(l * demping)
        R[start + k] += Float(r * demping)
    }
}

// niveau van één laag meten (verschil met vóór die laag)
func meet(_ naam: String, _ voor: [Float], _ van: Double, _ tot: Double) {
    var s = 0.0, p: Float = 0
    for i in Int(van * fs)..<Int(tot * fs) { let d = L[i] - voor[i]; s += Double(d * d); p = max(p, abs(d)) }
    print(String(format: "  %@ (%.0f-%.0f s): %.1f dB, piek %.1f dB", naam, van, tot,
                 10 * log10(s / ((tot - van) * fs) + 1e-12), 20 * log10(Double(p) + 1e-9)))
}

let gedemptOnderBrug: (Double) -> Double = { t in 1 - 0.55 * brugFactor(t) }

// water: open water en water onder een brug (met galm) lopen in elkaar over
var v0 = L
leg(laad("water-open"), bron: 15, op: 0, lengte: duur, doelDb: -28, plafondDb: -15) { t in 1 - brugFactor(t) }
leg(laad("water-brug"), bron: 30, op: 0, lengte: duur, doelDb: -27, plafondDb: -15) { t in brugFactor(t) }
meet("water", v0, 20, 40)

// wind: heel zacht, onder een brug bijna weg
v0 = L
leg(laad("wind"), bron: 10, op: 0, lengte: duur, doelDb: -39) { t in 1 - 0.8 * brugFactor(t) }
meet("wind", v0, 20, 40)

// 0:29-0:54 groepje op de brug (met de ladder): komt dichterbij als de boot nadert
v0 = L
leg(laad("publiek-nl"), bron: 4, op: 30, lengte: 23.5, doelDb: -32, vervaag: 3, helder: 3500) { t in
    pow(10, -7 * (1 - glad((t - 30) / 18)) / 20) * gedemptOnderBrug(t)
}
meet("groepje brug", v0, 42, 52)

// 1:34-1:43 kinderen op de brug, twee jongens op de leuning
v0 = L
leg(laad("straat-nl"), bron: 55, op: 94, lengte: 10, doelDb: -31, vervaag: 1.5, helder: 4000, extra: gedemptOnderBrug)
meet("kinderen", v0, 95, 102)

// 1:46-2:02 de overdekte markt, iets verder weg
v0 = L
leg(laad("markt"), bron: 12, op: 106, lengte: 16, doelDb: -33, vervaag: 2.5, helder: 2600, extra: gedemptOnderBrug)
meet("markt", v0, 109, 119)

// 2:15-2:37 menigte op de Stadhuisbrug: Nederlands gepraat van een oude 78-toerenplaat,
// met een grotere menigte eronder; zachter zodra de boot onder de brug vaart
v0 = L
leg(laad("publiek-nl-78"), bron: 2, op: 135, lengte: 22, doelDb: -29, vervaag: 2.5, helder: 5000, extra: gedemptOnderBrug)
leg(laad("publiek-groot"), bron: 30, op: 135, lengte: 22, doelDb: -32, vervaag: 3, helder: 4000, extra: gedemptOnderBrug)
meet("menigte", v0, 138, 152)

// fietsbel bij de menigte (fiets uit 1936 die langsrijdt en belt)
v0 = L
leg(laad("fietsbel"), bron: 1, op: 141.6, lengte: 7, doelDb: -33, vervaag: 0.8, helder: 6000)
meet("fietsbel", v0, 142, 148)

// trams. Op 1:17-1:23 rijdt er een in beeld over de brug: een opname van een tram
// uit 1904, het dichtstbij rond 1:20. De bel klinkt als hij in beeld komt en
// nog eens op 1:20. De andere trams rijden ergens achter de huizen.
v0 = L
leg(laad("tram-1904"), bron: 0, op: 73, lengte: 23.4, doelDb: -32, vervaag: 1, helder: 4500, plafondDb: -14)
let trambel = laad("trambel")
leg(trambel, bron: 0.55, op: 77.25, lengte: 1.6, doelDb: -26, vervaag: 0.3, helder: 6000)
leg(trambel, bron: 0.55, op: 80.55, lengte: 1.6, doelDb: -28, vervaag: 0.3, helder: 6000)
meet("tram 1:17", v0, 76, 84)
v0 = L
let tramVer1 = laad("tram-ver-1")
leg(tramVer1, bron: 3, op: 26, lengte: 28, doelDb: -37, vervaag: 3, helder: 1800)   // 0:32-0:42
leg(tramVer1, bron: 3, op: 101, lengte: 22, doelDb: -38, vervaag: 3, helder: 1600, extra: gedemptOnderBrug) // achter de markt
leg(laad("tram-ver-2"), bron: 0, op: 137, lengte: 19, doelDb: -34, vervaag: 2, helder: 2500, extra: gedemptOnderBrug) // bij de Stadhuisbrug
meet("trams in de verte", v0, 30, 42)

// zacht in- en uitfaden (de titelkaart is stil), en nergens te hard
var piek: Float = 0, piekT = 0.0, som = 0.0
for i in 0..<n {
    let t = Double(i) / fs
    let f = Float(glad((t - 1.0) / 2.0) * glad((duur - t) / 1.5))
    L[i] = tanh(L[i] * f * 1.4) / 1.4
    R[i] = tanh(R[i] * f * 1.4) / 1.4
    if max(abs(L[i]), abs(R[i])) > piek { piek = max(abs(L[i]), abs(R[i])); piekT = t }
    som += Double(L[i] * L[i] + R[i] * R[i]) / 2
}
print(String(format: "piek %.3f op %.2f s (%.1f dB), gemiddeld %.1f dB", piek, piekT,
             20 * log10(Double(piek)), 10 * log10(som / Double(n))))

// in een functie: zodra die klaar is, wordt het bestand gesloten en compleet weggeschreven
func schrijf() {
    let instellingen: [String: Any] = [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: fs,
                                       AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 128000]
    try? FileManager.default.removeItem(atPath: uitPad)
    let bestand = try! AVAudioFile(forWriting: URL(fileURLWithPath: uitPad), settings: instellingen,
                                   commonFormat: .pcmFormatFloat32, interleaved: false)
    let blok = 8192
    let buffer = AVAudioPCMBuffer(pcmFormat: bestand.processingFormat, frameCapacity: AVAudioFrameCount(blok))!
    var i = 0
    while i < n {
        let aantal = min(blok, n - i)
        for k in 0..<aantal {
            buffer.floatChannelData![0][k] = L[i + k]
            buffer.floatChannelData![1][k] = R[i + k]
        }
        buffer.frameLength = AVAudioFrameCount(aantal)
        try! bestand.write(from: buffer)
        i += aantal
    }
}
schrijf()
print("geschreven:", uitPad)
