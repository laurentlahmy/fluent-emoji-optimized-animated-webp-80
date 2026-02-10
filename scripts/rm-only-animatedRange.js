const fs = require("fs");
const path = require("path");

const rootDir = "../assets";

// Define the allowed sizes
const allowedSizes = [72, 80, 88, 96, 108, 112, 120, 128, 136, 144, 256];
// Map them to the exact filenames for quick lookup
const keepFiles = new Set(allowedSizes.map((n) => `Animated_${n}.webp`));

const cleanNestedDirectories = (dir) => {
	if (!fs.existsSync(dir)) {
		console.error(`Directory not found: ${dir}`);
		return;
	}

	// Get all items recursively
	const entries = fs.readdirSync(dir, { recursive: true, withFileTypes: true });

	// Process from bottom-up (reverse) to handle empty folders correctly
	for (let i = entries.length - 1; i >= 0; i--) {
		const entry = entries[i];
		const fullPath = path.join(entry.path, entry.name);

		if (entry.isFile()) {
			// Keep only if the filename exists in our Set
			if (!keepFiles.has(entry.name)) {
				fs.unlinkSync(fullPath);
				console.log(`Deleted: ${entry.name}`);
			}
		} else if (entry.isDirectory()) {
			// Remove folder if it's empty after file deletion
			if (fs.readdirSync(fullPath).length === 0) {
				fs.rmdirSync(fullPath);
				console.log(`Removed empty folder: ${fullPath}`);
			}
		}
	}
};

console.log("Starting cleanup of nested webp files...");
cleanNestedDirectories(rootDir);
console.log("Cleanup complete.");