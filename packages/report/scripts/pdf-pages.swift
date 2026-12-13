// PDF-Seiten als JPEG speichern (macOS, PDFKit) – Ersatz für pdftoppm, das es auf dieser Maschine nicht gibt.
// Aufruf: swift pdf-pages.swift <datei.pdf> <zielordner> <breite-px> <anteil> <name>=<suchtext> [<name>=<suchtext> …]
//   <anteil> (0–1): nur dieser obere Teil der Seite kommt ins Bild (0.55 = obere 55 %; 1 = ganze Seite) – so bleibt der Text
//   bei gleicher Breite größer und der leere untere Teil einer Seite fällt weg.
//   Je Paar wird die erste Seite (ab Seite 2, das Deckblatt zählt nicht) gesucht, deren Text <suchtext> enthält, und als
//   <zielordner>/<name>.jpg in der angegebenen Breite gespeichert. „<name>=#<n>“ nimmt direkt Seite n (1-basiert).
// Ausgabe je Bild: „<name>.jpg Seite <n> <breite>x<höhe>“. Fehlt ein Suchtext im PDF, endet das Skript mit Fehler.
import AppKit
import Foundation
import PDFKit

let args = CommandLine.arguments
guard args.count >= 6, let width = Int(args[3]), width > 0, let part = Double(args[4]), part > 0, part <= 1, let doc = PDFDocument(url: URL(fileURLWithPath: args[1])) else {
  FileHandle.standardError.write("Aufruf: swift pdf-pages.swift <datei.pdf> <zielordner> <breite-px> <anteil 0–1> <name>=<suchtext> …\n".data(using: .utf8)!)
  exit(2)
}
let outDir = URL(fileURLWithPath: args[2], isDirectory: true)
try FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)

/// Zeilenumbrüche und Mehrfach-Leerzeichen angleichen (Überschriften können im PDF umbrechen)
func flat(_ s: String) -> String { s.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ") }

for spec in args[5...] {
  guard let eq = spec.firstIndex(of: "=") else { FileHandle.standardError.write("Ungültig: \(spec)\n".data(using: .utf8)!); exit(2) }
  let name = String(spec[..<eq])
  let needle = String(spec[spec.index(after: eq)...])
  var index: Int? = nil
  if needle.hasPrefix("#"), let n = Int(needle.dropFirst()), n >= 1, n <= doc.pageCount { index = n - 1 }
  else { for i in 1..<doc.pageCount where flat(doc.page(at: i)?.string ?? "").contains(flat(needle)) { index = i; break } }
  guard let i = index, let page = doc.page(at: i) else {
    FileHandle.standardError.write("Keine Seite mit „\(needle)“ gefunden\n".data(using: .utf8)!)
    exit(1)
  }
  let box = page.bounds(for: .mediaBox)
  let scale = CGFloat(width) / box.width
  let fullHeight = box.height * scale
  let height = Int((fullHeight * CGFloat(part)).rounded())
  guard let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: width, pixelsHigh: height, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0),
        let ctx = NSGraphicsContext(bitmapImageRep: rep) else { exit(1) }
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = ctx
  ctx.cgContext.setFillColor(NSColor.white.cgColor)
  ctx.cgContext.fill(CGRect(x: 0, y: 0, width: width, height: height))
  ctx.cgContext.interpolationQuality = .high
  // Ursprung liegt unten links: die Seite so weit nach unten schieben, dass ihr oberer Teil im Bild liegt
  ctx.cgContext.translateBy(x: 0, y: CGFloat(height) - fullHeight)
  ctx.cgContext.scaleBy(x: scale, y: scale)
  page.draw(with: .mediaBox, to: ctx.cgContext)
  NSGraphicsContext.restoreGraphicsState()
  guard let jpeg = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.86]) else { exit(1) }
  try jpeg.write(to: outDir.appendingPathComponent("\(name).jpg"))
  print("\(name).jpg Seite \(i + 1) \(width)x\(height)")
}
