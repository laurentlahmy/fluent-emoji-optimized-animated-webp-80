import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import os from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuration optimized for M2 Pro
const CONFIG = {
    ASSETS_DIR: '../assets',
    // M2 Pro has 10-12 cores - use more concurrent processes
    CONCURRENT_CONVERSIONS: os.cpus().length - 2, // Leave 2 cores for system
    FFMPEG_OPTIONS: {
        // Optimized WebP settings
        lossless: '0',
        compression_level: '6', // Reduced from 6 for faster encoding
        quality: '100', // Slightly reduced from 100, imperceptible difference
        // quality: '80', // Slightly reduced from 100, imperceptible difference
        loop: '0',
        // Additional performance options
        preset: 'default',
        threads: '4' // Per-file thread count
    },
    // Multiple resolution sizes to generate
    RESOLUTIONS: [72],
    // RESOLUTIONS: [80, 88, 96, 108, 112, 120, 128, 136, 144, 256],
    // Skip files that already exist (optional)
    SKIP_EXISTING: true
};

class AnimatedImageConverter {
    private processedCount = 0;
    private errorCount = 0;
    private skippedCount = 0;
    private totalImages = 0;
    private totalConversions = 0; // Total number of resolution conversions
    private errors: Array<{ image: string; resolution: number; error?: string; exitCode?: number }> = [];
    private startTime: number | null = null;
    private activeConversions = 0;

    // Find all Animated.png files recursively (async)
    async findAnimatedImages(dir: string, fileList: string[] = []): Promise<string[]> {
        try {
            const items = await fs.readdir(dir);

            await Promise.all(
                items.map(async (item) => {
                    const fullPath = path.join(dir, item);
                    try {
                        const stat = await fs.stat(fullPath);
                        if (stat.isDirectory()) {
                            await this.findAnimatedImages(fullPath, fileList);
                        } else if (item === 'Animated.png') {
                            fileList.push(fullPath);
                        }
                    } catch (err: any) {
                        // Skip files we can't access
                        console.warn(`Warning: Cannot access ${fullPath}: ${err.message}`);
                    }
                })
            );
        } catch (err: any) {
            console.error(`Error reading directory ${dir}: ${err.message}`);
        }

        return fileList;
    }

    // Check if output file already exists
    async shouldSkipFile(imagePath: string, resolution: number): Promise<boolean> {
        if (!CONFIG.SKIP_EXISTING) return false;

        const dir = path.dirname(imagePath);
        const outputPath = path.join(dir, `Animated_${resolution}.webp`);

        try {
            await fs.access(outputPath);
            return true; // File exists
        } catch {
            return false; // File doesn't exist
        }
    }

    // Convert single animated PNG to WebP at a specific resolution
    async convertImage(
        imagePath: string,
        resolution: number
    ): Promise<{ success: boolean; skipped: boolean }> {
        const dir = path.dirname(imagePath);
        const outputPath = path.join(dir, `Animated_${resolution}.webp`);

        // Check if we should skip
        if (await this.shouldSkipFile(imagePath, resolution)) {
            const relativePath = path.relative(path.resolve(__dirname, CONFIG.ASSETS_DIR), imagePath);
            console.log(`⊘ Skipped (exists): ${relativePath} @ ${resolution}px`);
            this.skippedCount++;
            return { success: true, skipped: true };
        }

        this.activeConversions++;

        return new Promise((resolve) => {
            const ffmpegArgs = [
                '-y',
                '-i',
                imagePath,
                '-vf',
                `scale=${resolution}:${resolution}:flags=lanczos`, // High-quality scaling
                '-lossless',
                CONFIG.FFMPEG_OPTIONS.lossless,
                '-compression_level',
                CONFIG.FFMPEG_OPTIONS.compression_level,
                '-quality',
                CONFIG.FFMPEG_OPTIONS.quality,
                '-loop',
                CONFIG.FFMPEG_OPTIONS.loop,
                '-preset',
                CONFIG.FFMPEG_OPTIONS.preset,
                '-threads',
                CONFIG.FFMPEG_OPTIONS.threads,
                outputPath
            ];

            const ffmpeg = spawn('ffmpeg', ffmpegArgs, {
                stdio: ['ignore', 'pipe', 'pipe']
            });

            let errorOutput = '';

            ffmpeg.stderr.on('data', (data) => {
                errorOutput += data.toString();
            });

            ffmpeg.on('close', (code) => {
                this.activeConversions--;
                const relativePath = path.relative(path.resolve(__dirname, CONFIG.ASSETS_DIR), imagePath);

                if (code === 0) {
                    console.log(`✓ ${relativePath} @ ${resolution}px`);
                    this.processedCount++;
                    resolve({ success: true, skipped: false });
                } else {
                    console.error(`✗ Failed: ${relativePath} @ ${resolution}px (code ${code})`);
                    this.errors.push({
                        image: imagePath,
                        resolution,
                        error: errorOutput,
                        exitCode: code
                    });
                    this.errorCount++;
                    resolve({ success: false, skipped: false });
                }
            });

            ffmpeg.on('error', (error) => {
                this.activeConversions--;
                const relativePath = path.relative(path.resolve(__dirname, CONFIG.ASSETS_DIR), imagePath);
                console.error(`✗ Spawn error: ${relativePath} @ ${resolution}px`);
                this.errors.push({
                    image: imagePath,
                    resolution,
                    error: error.message
                });
                this.errorCount++;
                resolve({ success: false, skipped: false });
            });
        });
    }

    // Get elapsed time in human-readable format
    getElapsedTime(): string {
        if (!this.startTime) return '0s';

        const elapsed = Date.now() - this.startTime;
        const seconds = Math.floor(elapsed / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);

        if (hours > 0) {
            return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
        } else if (minutes > 0) {
            return `${minutes}m ${seconds % 60}s`;
        } else {
            return `${seconds}s`;
        }
    }

    // Process images with optimized concurrency
    async convertAll(): Promise<void> {
        this.startTime = Date.now();
        const assetsDir = path.resolve(__dirname, CONFIG.ASSETS_DIR);

        if (!fsSync.existsSync(assetsDir)) {
            console.error(`Assets directory not found: ${assetsDir}`);
            return;
        }

        console.log('🔍 Searching for Animated.png files...');
        const images = await this.findAnimatedImages(assetsDir);
        this.totalImages = images.length;
        this.totalConversions = images.length * CONFIG.RESOLUTIONS.length;

        if (images.length === 0) {
            console.log('No Animated.png files found.');
            return;
        }

        console.log(`\n📊 Configuration:`);
        console.log(`  Found: ${images.length} animated images`);
        console.log(`  Resolutions: ${CONFIG.RESOLUTIONS.join(', ')}px`);
        console.log(`  Total conversions: ${this.totalConversions}`);
        console.log(`  Concurrent: ${CONFIG.CONCURRENT_CONVERSIONS} conversions`);
        console.log(`  CPU cores: ${os.cpus().length}`);
        console.log(`  Compression: Level ${CONFIG.FFMPEG_OPTIONS.compression_level}`);
        console.log(`  Quality: ${CONFIG.FFMPEG_OPTIONS.quality}`);
        console.log(`  Skip existing: ${CONFIG.SKIP_EXISTING ? 'Yes' : 'No'}\n`);

        console.log('🚀 Starting conversions...\n');

        // Create a flat list of all conversions (image x resolution)
        const allConversions: Array<{ image: string; resolution: number }> = [];
        for (const image of images) {
            for (const resolution of CONFIG.RESOLUTIONS) {
                allConversions.push({ image, resolution });
            }
        }

        // Process with controlled concurrency using a queue
        const results = [];
        for (let i = 0; i < allConversions.length; i += CONFIG.CONCURRENT_CONVERSIONS) {
            const batch = allConversions.slice(i, i + CONFIG.CONCURRENT_CONVERSIONS);
            const batchResults = await Promise.all(
                batch.map((conv) => this.convertImage(conv.image, conv.resolution))
            );
            results.push(...batchResults);

            const progress = Math.min(i + CONFIG.CONCURRENT_CONVERSIONS, allConversions.length);
            const percent = ((progress / allConversions.length) * 100).toFixed(1);
            const eta = this.estimateTimeRemaining(progress, allConversions.length);

            console.log(
                `\n📈 Progress: ${progress}/${allConversions.length} (${percent}%) | Elapsed: ${this.getElapsedTime()} | ETA: ${eta}`
            );
        }

        this.printSummary();
    }

    // Estimate time remaining
    estimateTimeRemaining(completed: number, total: number): string {
        if (completed === 0 || !this.startTime) return 'calculating...';

        const elapsed = Date.now() - this.startTime;
        const rate = completed / elapsed; // items per ms
        const remaining = total - completed;
        const eta = remaining / rate;

        const seconds = Math.floor(eta / 1000);
        const minutes = Math.floor(seconds / 60);

        if (minutes > 0) {
            return `${minutes}m ${seconds % 60}s`;
        } else {
            return `${seconds}s`;
        }
    }

    // Print summary
    printSummary(): void {
        const totalTime = this.getElapsedTime();
        const assetsDir = path.resolve(__dirname, CONFIG.ASSETS_DIR);

        console.log('\n' + '='.repeat(60));
        console.log('                 CONVERSION SUMMARY');
        console.log('='.repeat(60));
        console.log(`Total images found:       ${this.totalImages}`);
        console.log(`Total conversions:        ${this.totalConversions}`);
        console.log(`✓ Successfully processed: ${this.processedCount}`);
        if (this.skippedCount > 0) {
            console.log(`⊘ Skipped (existing):     ${this.skippedCount}`);
        }
        console.log(`✗ Errors:                 ${this.errorCount}`);
        console.log(`⏱ Total time:             ${totalTime}`);

        if (this.processedCount > 0) {
            const avgTime = (Date.now() - this.startTime!) / this.processedCount / 1000;
            console.log(`📊 Average time/conversion: ${avgTime.toFixed(2)}s`);
        }

        console.log('='.repeat(60));

        if (this.errors.length > 0) {
            console.log('\n❌ Errors occurred in the following conversions:');
            for (const error of this.errors) {
                console.log(`\n${path.relative(assetsDir, error.image)} @ ${error.resolution}px`);
                console.log(`  Error: ${error.error || `Exit code ${error.exitCode}`}`);
            }

            // Save errors to file
            fsSync.writeFileSync(
                './animated-conversion-errors.json',
                JSON.stringify(this.errors, null, 2)
            );
            console.log('\n📄 Errors saved to: ./animated-conversion-errors.json');
        } else if (this.processedCount > 0) {
            console.log('\n🎉 All conversions completed successfully!');
        }
    }
}

// Check if ffmpeg is available
function checkFFmpeg(): Promise<boolean> {
    return new Promise((resolve) => {
        const ffmpeg = spawn('ffmpeg', ['-version']);

        ffmpeg.on('error', () => {
            console.error('❌ ERROR: ffmpeg is not installed or not in PATH.');
            console.error('Please install ffmpeg:');
            console.error('  brew install ffmpeg');
            console.error('  or visit: https://ffmpeg.org/download.html');
            resolve(false);
        });

        ffmpeg.on('close', (code) => {
            if (code === 0) {
                console.log('✓ ffmpeg found\n');
            }
            resolve(code === 0);
        });
    });
}

// Main execution
(async () => {
    console.log('🎬 Animated Image Converter for M2 Pro MacBook\n');

    const hasFFmpeg = await checkFFmpeg();
    if (!hasFFmpeg) {
        process.exit(1);
    }

    const converter = new AnimatedImageConverter();
    await converter.convertAll();
})();