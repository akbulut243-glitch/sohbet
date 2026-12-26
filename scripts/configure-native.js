"use strict";

const fs = require("fs");
const path = require("path");

const target = (process.argv[2] || "all").toLowerCase();
const rootDir = path.resolve(__dirname, "..");

function configureServerUrl() {
  const url = (process.env.SOHBET_SERVER_URL || "").trim().replace(/\/+$/, "");
  if (!url) return;
  const configPath = path.join(rootDir, "public", "config.js");
  fs.writeFileSync(configPath, `window.SOHBET_DEFAULT_SERVER_URL = ${JSON.stringify(url)};\n`, "utf8");
  console.log("[config] Varsayilan sunucu adresi ayarlandi:", url);
}

function configureAndroid() {
  const manifestPath = path.join(rootDir, "android", "app", "src", "main", "AndroidManifest.xml");
  if (!fs.existsSync(manifestPath)) {
    console.log("[android] AndroidManifest.xml bulunamadi, atlandi.");
    return;
  }

  let xml = fs.readFileSync(manifestPath, "utf8");
  const permissions = [
    "android.permission.INTERNET",
    "android.permission.ACCESS_NETWORK_STATE",
    "android.permission.CAMERA",
    "android.permission.RECORD_AUDIO",
    "android.permission.MODIFY_AUDIO_SETTINGS"
  ];

  const toAdd = permissions
    .filter((p) => !xml.includes(p))
    .map((p) => `    <uses-permission android:name="${p}" />`);

  if (toAdd.length > 0) {
    xml = xml.replace("<application", toAdd.join("\n") + "\n\n    <application");
  }

  if (!xml.includes("android:usesCleartextTraffic")) {
    xml = xml.replace("<application", '<application android:usesCleartextTraffic="true"');
  }

  fs.writeFileSync(manifestPath, xml, "utf8");
  console.log("[android] Kamera, mikrofon ve ag izinleri AndroidManifest.xml dosyasina eklendi.");
}

function configureIos() {
  const plistPath = path.join(rootDir, "ios", "App", "App", "Info.plist");
  if (!fs.existsSync(plistPath)) {
    console.log("[ios] Info.plist bulunamadi, atlandi.");
    return;
  }

  let plist = fs.readFileSync(plistPath, "utf8");
  const entries = [
    ["NSCameraUsageDescription", "Görüntülü görüşme ve fotoğraf paylaşımı için kamera izni gereklidir."],
    ["NSMicrophoneUsageDescription", "Sesli ve görüntülü görüşme için mikrofon izni gereklidir."],
    ["NSPhotoLibraryUsageDescription", "Sohbette fotoğraf paylaşmak için galeri izni gereklidir."],
    ["NSPhotoLibraryAddUsageDescription", "Paylaşılan fotoğrafları kaydetmek için galeri izni gereklidir."]
  ];

  let additions = "";
  for (const [key, val] of entries) {
    if (!plist.includes(`<key>${key}</key>`)) {
      additions += `\t<key>${key}</key>\n\t<string>${val}</string>\n`;
    }
  }
  if (!plist.includes("<key>ITSAppUsesNonExemptEncryption</key>")) {
    additions += "\t<key>ITSAppUsesNonExemptEncryption</key>\n\t<false/>\n";
  }

  if (additions) {
    const idx = plist.lastIndexOf("</dict>");
    if (idx !== -1) {
      plist = plist.slice(0, idx) + additions + plist.slice(idx);
    }
  }

  fs.writeFileSync(plistPath, plist, "utf8");
  console.log("[ios] Kamera, mikrofon ve galeri izinleri Info.plist dosyasina eklendi.");

  // Configure native iOS AVAudioSession for WebRTC microphone + loudspeaker in WKWebView!
  const appDelegatePath = path.join(rootDir, "ios", "App", "App", "AppDelegate.swift");
  if (fs.existsSync(appDelegatePath)) {
    let swift = fs.readFileSync(appDelegatePath, "utf8");
    if (!swift.includes("import AVFoundation")) {
      swift = swift.replace("import UIKit", "import UIKit\nimport AVFoundation");
    }
    if (!swift.includes("AVAudioSession.sharedInstance()")) {
      const audioSetup =
        "        let audioSession = AVAudioSession.sharedInstance()\n" +
        "        try? audioSession.setCategory(.playAndRecord, mode: .videoChat, options: [.defaultToSpeaker, .allowBluetooth])\n" +
        "        try? audioSession.setActive(true)\n" +
        "        return true";
      swift = swift.replace("return true", audioSetup);
    }
    fs.writeFileSync(appDelegatePath, swift, "utf8");
    console.log("[ios] AVAudioSession (.playAndRecord + .videoChat + .defaultToSpeaker) AppDelegate.swift dosyasina eklendi.");
  }
}

configureServerUrl();
if (target === "android" || target === "all") configureAndroid();
if (target === "ios" || target === "all") configureIos();
