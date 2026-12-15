// Zet de geluidsband (m4a) onder de video (mp4), zonder het beeld opnieuw te coderen.
// Gebruik: swift samenvoegen.swift <video.mp4> <geluid.m4a> <uit.mp4>
import AVFoundation

let a = CommandLine.arguments
let video = AVURLAsset(url: URL(fileURLWithPath: a[1]))
let geluid = AVURLAsset(url: URL(fileURLWithPath: a[2]))
let uit = URL(fileURLWithPath: a[3])
try? FileManager.default.removeItem(at: uit)

let samen = AVMutableComposition()
let beeldBron = video.tracks(withMediaType: .video)[0]
let lengte = CMTimeRange(start: .zero, duration: video.duration)
let beeld = samen.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
try! beeld.insertTimeRange(lengte, of: beeldBron, at: .zero)
beeld.preferredTransform = beeldBron.preferredTransform
let geluidBron = geluid.tracks(withMediaType: .audio)[0]
let geluidLengte = CMTimeRange(start: .zero, duration: CMTimeMinimum(video.duration, geluid.duration))
let spoor = samen.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!
try! spoor.insertTimeRange(geluidLengte, of: geluidBron, at: .zero)

let export = AVAssetExportSession(asset: samen, presetName: AVAssetExportPresetPassthrough)!
export.outputURL = uit
export.outputFileType = .mp4
export.shouldOptimizeForNetworkUse = true // index vooraan: de video kan starten voor hij helemaal binnen is
let klaar = DispatchSemaphore(value: 0)
export.exportAsynchronously { klaar.signal() }
klaar.wait()
print(export.status == .completed ? "klaar: \(uit.path)" : "mislukt: \(String(describing: export.error))")
