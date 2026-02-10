const fs = require("fs");
const path = require("path");

// Change this to your target directory
const targetDir = "../assets";

const removeWebpFiles = (dir) => {
	// Read all files and folders recursively
	const files = fs.readdirSync(dir, { recursive: true });

	files.forEach((file) => {
		const filePath = path.join(dir, file);

		// Check if it's a file and ends with .webp
		if (path.extname(file).toLowerCase() === ".svg") {
			try {
				fs.unlinkSync(filePath);
				console.log(`Deleted: ${filePath}`);
			} catch (err) {
				console.error(`Error deleting ${filePath}:`, err.message);
			}
		}
	});
};

console.log("Starting cleanup...");
removeWebpFiles(targetDir);
console.log("Cleanup complete.");