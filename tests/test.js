#!/usr/bin/env node

const sharp = require("sharp");
const path = require("path");

// Get input file from command line argument
const inputFile = process.argv[2];

if (!inputFile) {
	console.error("Usage: node resize.js <input-file>");
	console.error("Example: node resize.js animated.webp");
	process.exit(1);
}

// Create output filename (adds '-128x128' before extension)
const ext = path.extname(inputFile);
const baseName = path.basename(inputFile, ext);
const outputFile = `${baseName}-128x128${ext}`;

// Resize to 128x128, preserving animation
sharp(inputFile, { animated: true }) // Key: animated option
	.resize(128, 128, {
		fit: "cover",
		position: "center",
	})
	.webp() // Ensure WebP output
	.toFile(outputFile)
	.then((info) => {
		console.log(`✓ Resized to 128x128 (animation preserved)`);
		console.log(`  Input:  ${inputFile}`);
		console.log(`  Output: ${outputFile}`);
		console.log(`  Size:   ${Math.round(info.size / 1024)}KB`);
	})
	.catch((err) => {
		console.error("Error:", err.message);
		process.exit(1);
	});