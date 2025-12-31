// Global Variables
let audioContext;
let originalAudioBuffer;
let sampleRate = 44100;
const audioUrls = [];

// Splash Screen Handler
window.addEventListener('load', () => {
    setTimeout(() => {
        const splashScreen = document.getElementById('splashScreen');
        splashScreen.style.animation = 'fadeOut 0.5s ease';
        setTimeout(() => {
            splashScreen.style.display = 'none';
        }, 500);
    }, 2500);
});

// Close Success Modal
function closeSuccessModal() {
    document.getElementById('successModal').style.display = 'none';
}

// Update Control Values Display
document.getElementById('noiseLevel').addEventListener('input', (e) => {
    document.getElementById('noiseValue').textContent = e.target.value;
});

document.getElementById('cutoffFreq').addEventListener('input', (e) => {
    document.getElementById('cutoffValue').textContent = e.target.value;
});

document.getElementById('filterOrder').addEventListener('input', (e) => {
    document.getElementById('orderValue').textContent = e.target.value;
});

// Mix audio to mono
function mixToMono(audioBuffer) {
    const channels = audioBuffer.numberOfChannels;
    const len = audioBuffer.length;
    if (channels === 1) return audioBuffer.getChannelData(0).slice();

    const result = new Float32Array(len);
    for (let ch = 0; ch < channels; ch++) {
        const data = audioBuffer.getChannelData(ch);
        for (let i = 0; i < len; i++) {
            result[i] += data[i] / channels;
        }
    }
    return result;
}

// File Upload Handler
document.getElementById('audioFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (file) {
        await loadAudioFile(file);
    }
});

// Drag and Drop Handlers
const fileUploadZone = document.getElementById('fileUploadZone');

fileUploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    fileUploadZone.classList.add('drag-over');
});

fileUploadZone.addEventListener('dragleave', (e) => {
    e.preventDefault();
    e.stopPropagation();
    fileUploadZone.classList.remove('drag-over');
});

fileUploadZone.addEventListener('drop', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    fileUploadZone.classList.remove('drag-over');

    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('audio/')) {
        await loadAudioFile(file);
    } else {
        alert('❌ Please upload a valid audio file');
    }
});

// Load Audio File
async function loadAudioFile(file) {
    try {
        if (!audioContext) {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }

        if (audioContext.state === 'suspended') {
            await audioContext.resume();
        }

        const arrayBuffer = await file.arrayBuffer();
        const decoded = await audioContext.decodeAudioData(arrayBuffer);
        originalAudioBuffer = decoded;
        sampleRate = originalAudioBuffer.sampleRate;

        const monoData = mixToMono(originalAudioBuffer);
        originalAudioBuffer._monoData = monoData;

        document.getElementById('fileInfo').style.display = 'block';
        document.getElementById('fileDetails').innerHTML = `
            <p>📁 Name: ${file.name}</p>
            <p>⏱️ Duration: ${originalAudioBuffer.duration.toFixed(2)} seconds</p>
            <p>🎚️ Sample Rate: ${sampleRate} Hz</p>
            <p>📊 Channels: ${originalAudioBuffer.numberOfChannels}</p>
        `;

        document.getElementById('processBtn').disabled = false;
        document.getElementById('successModal').style.display = 'flex';
    } catch (error) {
        console.error('Error loading audio file:', error);
        alert('❌ Error loading file: ' + (error && error.message ? error.message : error));
    }
}

// Generate Test Tone
document.getElementById('generateToneBtn').addEventListener('click', () => {
    try {
        if (!audioContext) {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }

        const duration = 3;
        const frequency = 440;
        sampleRate = audioContext.sampleRate;
        const numSamples = duration * sampleRate;

        originalAudioBuffer = audioContext.createBuffer(1, numSamples, sampleRate);
        const channelData = originalAudioBuffer.getChannelData(0);

        for (let i = 0; i < numSamples; i++) {
            channelData[i] = 0.5 * Math.sin(2 * Math.PI * frequency * i / sampleRate);
        }

        originalAudioBuffer._monoData = channelData.slice();

        document.getElementById('fileInfo').style.display = 'block';
        document.getElementById('fileDetails').innerHTML = `
            <p>🎹 Test Tone (440 Hz)</p>
            <p>⏱️ Duration: ${duration} seconds</p>
            <p>🎚️ Sample Rate: ${sampleRate} Hz</p>
        `;

        document.getElementById('processBtn').disabled = false;
        document.getElementById('successModal').style.display = 'flex';
    } catch (error) {
        console.error('Error generating test tone:', error);
        alert('❌ Error generating test tone: ' + error.message);
    }
});

// Process Audio Button Handler
document.getElementById('processBtn').addEventListener('click', async () => {
    if (!originalAudioBuffer) return;

    const noiseLevel = parseFloat(document.getElementById('noiseLevel').value);
    const cutoffFreq = parseFloat(document.getElementById('cutoffFreq').value);
    const filterOrder = parseInt(document.getElementById('filterOrder').value);

    document.getElementById('loadingIndicator').classList.add('active');
    document.getElementById('processBtn').disabled = true;

    try {
        await processAudio(noiseLevel, cutoffFreq, filterOrder);
    } catch (error) {
        console.error('Error processing audio:', error);
        alert('❌ Error processing audio: ' + (error && error.message ? error.message : error));
    } finally {
        document.getElementById('loadingIndicator').classList.remove('active');
        document.getElementById('processBtn').disabled = false;
    }
});

// Process Audio Function
async function processAudio(noiseLevel, cutoffFreq, filterOrder) {
    const channelData = originalAudioBuffer._monoData ? originalAudioBuffer._monoData : mixToMono(originalAudioBuffer);
    const n = channelData.length;

    // Add noise
    const noisyData = new Float32Array(n);
    const noiseArr = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        const noise = noiseLevel * (Math.random() * 2 - 1);
        noiseArr[i] = noise;
        noisyData[i] = channelData[i] + noise;
    }

    // Compute SNR
    const snr = computeSNR(channelData, noiseArr);

    // Apply filter
    const filteredData = await applyLowpassFilter(noisyData, cutoffFreq, sampleRate, filterOrder);

    // Display results
    displayResults(channelData, noisyData, filteredData, snr);
}

// Compute SNR (dB)
function computeSNR(signal, noise) {
    let signalPower = 0,
        noisePower = 0;
    for (let i = 0; i < signal.length; i++) {
        signalPower += signal[i] * signal[i];
        noisePower += noise[i] * noise[i];
    }
    if (noisePower <= 0 && signalPower <= 0) return NaN;
    if (noisePower <= 0) return Infinity;
    if (signalPower <= 0) return -Infinity;
    const ratio = signalPower / noisePower;
    return 10 * Math.log10(ratio);
}

// Apply Lowpass Filter with Butterworth Design
async function applyLowpassFilter(data, cutoffFreq, sampleRate, order) {
    const len = data.length;
    const offlineCtx = new OfflineAudioContext(1, len, sampleRate);

    const buffer = offlineCtx.createBuffer(1, len, sampleRate);
    buffer.copyToChannel(data, 0);

    const src = offlineCtx.createBufferSource();
    src.buffer = buffer;

    // Each biquad filter provides 2nd order filtering
    const biquadCount = Math.max(1, Math.ceil(order / 2));

    let node = src;
    for (let i = 0; i < biquadCount; i++) {
        const biquad = offlineCtx.createBiquadFilter();
        biquad.type = 'lowpass';
        biquad.frequency.value = cutoffFreq;
        
        // Butterworth Q values for cascaded filters
        // For better frequency response
        if (order === 1 || biquadCount === 1) {
            biquad.Q.value = 0.707; // Standard Butterworth
        } else {
            // Calculate Q for Butterworth filter cascade
            const angle = Math.PI / (2 * order) * (2 * i + 1);
            biquad.Q.value = 1 / (2 * Math.cos(angle));
        }
        
        node.connect(biquad);
        node = biquad;
    }

    node.connect(offlineCtx.destination);
    src.start(0);

    const rendered = await offlineCtx.startRendering();
    return rendered.getChannelData(0).slice();
}

// Optimized FFT using Cooley-Tukey algorithm (radix-2)
function fastFFT(data) {
    const n = data.length;
    
    // Find next power of 2
    let fftSize = 1;
    while (fftSize < n) fftSize *= 2;
    
    // Pad with zeros if necessary
    const paddedData = new Float32Array(fftSize);
    for (let i = 0; i < n; i++) {
        paddedData[i] = data[i];
    }
    
    // Apply Hanning window for better frequency resolution
    const windowed = new Float32Array(fftSize);
    for (let i = 0; i < fftSize; i++) {
        const window = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
        windowed[i] = paddedData[i] * window;
    }
    
    // Bit-reversal permutation
    const real = new Float32Array(fftSize);
    const imag = new Float32Array(fftSize);
    
    for (let i = 0; i < fftSize; i++) {
        const j = reverseBits(i, Math.log2(fftSize));
        real[j] = windowed[i];
        imag[j] = 0;
    }
    
    // Cooley-Tukey FFT
    for (let size = 2; size <= fftSize; size *= 2) {
        const halfSize = size / 2;
        const step = (2 * Math.PI) / size;
        
        for (let i = 0; i < fftSize; i += size) {
            for (let j = 0; j < halfSize; j++) {
                const angle = -j * step;
                const cos = Math.cos(angle);
                const sin = Math.sin(angle);
                
                const evenIdx = i + j;
                const oddIdx = i + j + halfSize;
                
                const tempReal = cos * real[oddIdx] - sin * imag[oddIdx];
                const tempImag = cos * imag[oddIdx] + sin * real[oddIdx];
                
                real[oddIdx] = real[evenIdx] - tempReal;
                imag[oddIdx] = imag[evenIdx] - tempImag;
                real[evenIdx] += tempReal;
                imag[evenIdx] += tempImag;
            }
        }
    }
    
    // Compute magnitude spectrum
    const halfSize = Math.floor(fftSize / 2);
    const result = new Float32Array(halfSize);
    
    for (let i = 0; i < halfSize; i++) {
        const magnitude = Math.sqrt(real[i] * real[i] + imag[i] * imag[i]);
        result[i] = magnitude / fftSize * 2; // Normalize
    }
    
    return result;
}

// Helper function for bit reversal
function reverseBits(x, bits) {
    let result = 0;
    for (let i = 0; i < bits; i++) {
        result = (result << 1) | (x & 1);
        x >>= 1;
    }
    return result;
}

// Display Results
function displayResults(original, noisy, filtered, snr) {
    // Show statistics
    document.getElementById('statsSection').style.display = 'block';
    document.getElementById('snrValue').textContent = isFinite(snr) ? snr.toFixed(1) : '∞';
    document.getElementById('durationValue').textContent = originalAudioBuffer.duration.toFixed(2);
    document.getElementById('samplesValue').textContent = original.length.toLocaleString();

    // Draw charts
    document.getElementById('chartsSection').style.display = 'block';
    drawSpectrum(noisy, filtered);
    drawWaveform(original, noisy, filtered);

    // Create audio elements
    document.getElementById('audioSection').style.display = 'block';
    createAudioElement('originalAudio', original);
    createAudioElement('noisyAudio', noisy);
    createAudioElement('filteredAudio', filtered);
}

// Draw Spectrum Chart with Enhanced Features
function drawSpectrum(noisy, filtered) {
    const canvas = document.getElementById('spectrumChart');
    const ctx = canvas.getContext('2d');
    canvas.width = canvas.offsetWidth;
    canvas.height = 300;

    const fftSize = 8192; // Increased for better resolution
    const noisySegment = noisy.slice(0, Math.min(noisy.length, fftSize));
    const filteredSegment = filtered.slice(0, Math.min(filtered.length, fftSize));

    const noisyFFT = fastFFT(noisySegment);
    const filteredFFT = fastFFT(filteredSegment);

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw grid
    ctx.strokeStyle = '#e0e0e0';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= 10; i++) {
        const y = (i / 10) * canvas.height;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }
    
    for (let i = 0; i <= 10; i++) {
        const x = (i / 10) * canvas.width;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }

    // Convert to dB scale for better visualization
    const noisyDB = new Float32Array(noisyFFT.length);
    const filteredDB = new Float32Array(filteredFFT.length);
    
    let maxDB = -Infinity;
    let minDB = Infinity;
    
    for (let i = 0; i < noisyFFT.length; i++) {
        noisyDB[i] = 20 * Math.log10(Math.max(noisyFFT[i], 1e-10));
        filteredDB[i] = 20 * Math.log10(Math.max(filteredFFT[i], 1e-10));
        
        maxDB = Math.max(maxDB, noisyDB[i], filteredDB[i]);
        minDB = Math.min(minDB, noisyDB[i], filteredDB[i]);
    }
    
    const dbRange = maxDB - minDB;

    // Draw noisy spectrum with gradient
    const gradientNoisy = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradientNoisy.addColorStop(0, '#667eea');
    gradientNoisy.addColorStop(1, 'rgba(102, 126, 234, 0.3)');
    
    ctx.strokeStyle = '#667eea';
    ctx.fillStyle = gradientNoisy;
    ctx.lineWidth = 2;
    ctx.beginPath();
    
    for (let i = 0; i < noisyDB.length; i++) {
        const x = (i / noisyDB.length) * canvas.width;
        const normalized = (noisyDB[i] - minDB) / dbRange;
        const y = canvas.height - (normalized * canvas.height * 0.85 + canvas.height * 0.05);
        
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    
    // Fill under curve
    const lastX = canvas.width;
    const lastY = canvas.height - ((noisyDB[noisyDB.length - 1] - minDB) / dbRange * canvas.height * 0.85 + canvas.height * 0.05);
    ctx.lineTo(lastX, lastY);
    ctx.lineTo(canvas.width, canvas.height);
    ctx.lineTo(0, canvas.height);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Draw filtered spectrum with gradient
    const gradientFiltered = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradientFiltered.addColorStop(0, '#e74c3c');
    gradientFiltered.addColorStop(1, 'rgba(231, 76, 60, 0.3)');
    
    ctx.strokeStyle = '#e74c3c';
    ctx.fillStyle = gradientFiltered;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    
    for (let i = 0; i < filteredDB.length; i++) {
        const x = (i / filteredDB.length) * canvas.width;
        const normalized = (filteredDB[i] - minDB) / dbRange;
        const y = canvas.height - (normalized * canvas.height * 0.85 + canvas.height * 0.05);
        
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    
    const lastXFiltered = canvas.width;
    const lastYFiltered = canvas.height - ((filteredDB[filteredDB.length - 1] - minDB) / dbRange * canvas.height * 0.85 + canvas.height * 0.05);
    ctx.lineTo(lastXFiltered, lastYFiltered);
    ctx.lineTo(canvas.width, canvas.height);
    ctx.lineTo(0, canvas.height);
    ctx.closePath();
    ctx.globalAlpha = 0.5;
    ctx.fill();
    ctx.globalAlpha = 1.0;
    ctx.stroke();

    // Add frequency labels
    ctx.fillStyle = '#333';
    ctx.font = 'bold 12px Arial';
    const nyquist = sampleRate / 2;
    
    for (let i = 0; i <= 5; i++) {
        const freq = (i / 5) * nyquist;
        const x = (i / 5) * canvas.width;
        ctx.fillText(Math.round(freq) + ' Hz', x + 5, canvas.height - 5);
    }
    
    // Add dB labels
    for (let i = 0; i <= 4; i++) {
        const db = maxDB - (i / 4) * dbRange;
        const y = (i / 4) * canvas.height + 15;
        ctx.fillText(db.toFixed(0) + ' dB', 5, y);
    }

    // Add title and legend
    ctx.fillStyle = '#333';
    ctx.font = 'bold 16px Arial';
    ctx.fillText('Frequency Spectrum (dB Scale)', 10, 20);
    
    ctx.font = '14px Arial';
    ctx.fillStyle = '#667eea';
    ctx.fillRect(10, 35, 15, 15);
    ctx.fillStyle = '#333';
    ctx.fillText('With Noise', 30, 47);
    
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(130, 35, 15, 15);
    ctx.fillStyle = '#333';
    ctx.fillText('After Filtering', 150, 47);
}

// Draw Waveform Chart with Enhanced Features
function drawWaveform(original, noisy, filtered) {
    const canvas = document.getElementById('waveformChart');
    const ctx = canvas.getContext('2d');
    canvas.width = canvas.offsetWidth;
    canvas.height = 300;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const samples = 2000; // Increased for smoother lines
    const step = Math.max(1, Math.floor(original.length / samples));

    // Draw grid
    ctx.strokeStyle = '#e0e0e0';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= 10; i++) {
        const y = (i / 10) * canvas.height;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }
    
    for (let i = 0; i <= 10; i++) {
        const x = (i / 10) * canvas.width;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }

    // Center line (zero amplitude)
    ctx.strokeStyle = '#999';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, canvas.height / 2);
    ctx.lineTo(canvas.width, canvas.height / 2);
    ctx.stroke();

    // Draw noisy signal (background, lighter)
    ctx.strokeStyle = 'rgba(189, 195, 199, 0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < Math.min(samples, Math.floor(noisy.length / step)); i++) {
        const x = (i / samples) * canvas.width;
        const y = canvas.height / 2 - noisy[i * step] * canvas.height / 2.5;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Draw original signal
    ctx.strokeStyle = '#2ecc71';
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(46, 204, 113, 0.5)';
    ctx.shadowBlur = 3;
    ctx.beginPath();
    for (let i = 0; i < Math.min(samples, Math.floor(original.length / step)); i++) {
        const x = (i / samples) * canvas.width;
        const y = canvas.height / 2 - original[i * step] * canvas.height / 2.5;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Draw filtered signal
    ctx.strokeStyle = '#e74c3c';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = 'rgba(231, 76, 60, 0.5)';
    ctx.shadowBlur = 3;
    ctx.beginPath();
    for (let i = 0; i < Math.min(samples, Math.floor(filtered.length / step)); i++) {
        const x = (i / samples) * canvas.width;
        const y = canvas.height / 2 - filtered[i * step] * canvas.height / 2.5;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Add amplitude labels
    ctx.fillStyle = '#333';
    ctx.font = 'bold 11px Arial';
    ctx.fillText('+1.0', 5, 15);
    ctx.fillText('0.0', 5, canvas.height / 2 + 5);
    ctx.fillText('-1.0', 5, canvas.height - 5);

    // Add time labels
    const duration = original.length / sampleRate;
    for (let i = 0; i <= 5; i++) {
        const time = (i / 5) * duration;
        const x = (i / 5) * canvas.width;
        ctx.fillText(time.toFixed(2) + 's', x + 5, canvas.height - 5);
    }

    // Title and legend
    ctx.fillStyle = '#333';
    ctx.font = 'bold 16px Arial';
    ctx.fillText('Time Domain Waveform', 10, 20);
    
    ctx.font = '14px Arial';
    
    ctx.fillStyle = 'rgba(189, 195, 199, 0.8)';
    ctx.fillRect(10, 35, 15, 15);
    ctx.fillStyle = '#333';
    ctx.fillText('Noisy', 30, 47);
    
    ctx.fillStyle = '#2ecc71';
    ctx.fillRect(90, 35, 15, 15);
    ctx.fillStyle = '#333';
    ctx.fillText('Original', 110, 47);
    
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(180, 35, 15, 15);
    ctx.fillStyle = '#333';
    ctx.fillText('Filtered', 200, 47);
}

// Create Audio Element
function createAudioElement(elementId, data) {
    const buffer = audioContext.createBuffer(1, data.length, sampleRate);
    buffer.copyToChannel(data, 0);

    const offlineContext = new OfflineAudioContext(1, data.length, sampleRate);
    const source = offlineContext.createBufferSource();
    source.buffer = buffer;
    source.connect(offlineContext.destination);
    source.start();

    offlineContext.startRendering()
        .then((renderedBuffer) => {
            const wav = audioBufferToWav(renderedBuffer);
            const blob = new Blob([wav], {
                type: 'audio/wav'
            });
            const url = URL.createObjectURL(blob);

            audioUrls.push(url);

            const audioElement = document.getElementById(elementId);
            audioElement.src = url;
        })
        .catch(error => {
            console.error('Error rendering audio:', error);
            alert('❌ Error creating audio playback: ' + (error && error.message ? error.message : error));
        });
}

// Convert Audio Buffer to WAV
function audioBufferToWav(buffer) {
    const numChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const format = 1; // PCM
    const bitDepth = 16;

    const bytesPerSample = bitDepth / 8;
    const blockAlign = numChannels * bytesPerSample;
    const dataLength = buffer.length * blockAlign;
    const bufferLength = 44 + dataLength;

    const arrayBuffer = new ArrayBuffer(bufferLength);
    const view = new DataView(arrayBuffer);

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataLength, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, format, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitDepth, true);
    writeString(view, 36, 'data');
    view.setUint32(40, dataLength, true);

    let offset = 44;
    const channels = [];
    for (let ch = 0; ch < numChannels; ch++) {
        channels.push(buffer.getChannelData(ch));
    }

    for (let i = 0; i < buffer.length; i++) {
        for (let ch = 0; ch < numChannels; ch++) {
            let sample = Math.max(-1, Math.min(1, channels[ch][i]));
            view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
            offset += 2;
        }
    }

    return arrayBuffer;
}

// Write String to DataView
function writeString(view, offset, string) {
    for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
    }
}

// Cleanup Audio URLs
function cleanupAudioUrls() {
    audioUrls.forEach(url => {
        try {
            URL.revokeObjectURL(url);
        } catch (e) {
            console.warn('Could not revoke URL:', e);
        }
    });
    audioUrls.length = 0;
}

// Reset Button Handler
document.getElementById('resetBtn').addEventListener('click', () => {
    cleanupAudioUrls();

    if (audioContext) {
        audioContext.close().then(() => {
            location.reload();
        }).catch(() => {
            location.reload();
        });
    } else {
        location.reload();
    }
});

// Cleanup on Page Unload
window.addEventListener('beforeunload', () => {
    cleanupAudioUrls();
    if (audioContext) {
        audioContext.close();
    }
});