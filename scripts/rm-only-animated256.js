const fs = require("fs");
const path = require("path");

// Set the root directory you want to clean
const rootDir = "./your-target-folder";

const cleanDirectory = (dir) => {
	// Get all files and folders recursively
	const allEntries = fs.readdirSync(dir, {
		recursive: true,
		withFileTypes: true,
	});

	// We iterate backwards (bottom-up) so we can delete empty folders after files are gone
	for (let i = allEntries.length - 1; i >= 0; i--) {
		const entry = allEntries[i];
		const fullPath = path.join(entry.path, entry.name);

		if (entry.isFile()) {
			// If the file is NOT our target, delete it
			if (entry.name !== "Animated_256.webp") {
				fs.unlinkSync(fullPath);
				console.log(`Deleted file: ${fullPath}`);
			}
		} else if (entry.isDirectory()) {
			// Optional: Delete the folder if it's empty after the file cleanup
			const contents = fs.readdirSync(fullPath);
			if (contents.length === 0) {
				fs.rmdirSync(fullPath);
				console.log(`Deleted empty folder: ${fullPath}`);
			}
		}
	}
};

console.log("Starting cleanup...");
cleanDirectory(rootDir);
console.log("Cleanup complete.");