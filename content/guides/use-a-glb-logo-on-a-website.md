---
title: Use your 3D logo (GLB) on a website, in AR, in slides and in Blender
description: What a GLB file is and where it works: embedding a rotatable 3D logo on a website, viewing it in AR on Android and iPhone, adding it to PowerPoint, and opening it in Blender.
publish: 2026-11-08
cta: Download your logo as GLB
---
Logo Sculptor exports your 3D logo as a GLB file: the binary form of glTF, the open standard for 3D on the web. One file holds the shape and its material (chrome, gold, marble, glass or your colours). Here's where you can use it.

## On a website

The simplest way is Google's open-source `<model-viewer>` web component. Include its script on your page and add one tag pointing at your GLB. Visitors can then rotate the logo with a mouse or a finger. It supports auto-rotate, and it can open AR on supported phones. Keep the file next to your page and set a poster image for slow connections.

## In augmented reality

- **Android:** model-viewer can hand the GLB to Android's AR viewer (Scene Viewer) on supported phones.
- **iPhone and iPad:** Apple's AR Quick Look uses the USDZ format, not GLB. model-viewer can convert the model for iOS when someone taps the AR button, or you can convert the GLB to USDZ with Apple's Reality Converter on a Mac.

## In presentations

Recent versions of PowerPoint on Windows and Mac can insert 3D models, including GLB (Insert › 3D Models), and animate them with the Morph transition. A logo that turns between two slides is an easy title-slide upgrade.

## In Blender and other 3D apps

Blender imports glTF and GLB (File › Import › glTF 2.0), materials included, so the logo becomes a starting point for a custom scene. Most game engines and 3D tools also read glTF.

## Keep it light

A logo GLB is usually small: well under a megabyte unless the logo is very detailed. Marble includes its texture image, which adds a little.

<details><summary>Why does my glass logo look different in other apps?</summary><p>Glass relies on refraction (transmission), which each viewer handles a little differently. Some show it as frosted or tinted plastic. Metals look the most consistent everywhere.</p></details>
