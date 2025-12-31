import numpy as np
import matplotlib.pyplot as plt
from matplotlib.backends.backend_tkagg import FigureCanvasTkAgg, NavigationToolbar2Tk
import librosa
from scipy.signal import butter, lfilter, freqz
import tkinter as tk
from tkinter import ttk, filedialog, messagebox
import sounddevice as sd
import threading
from pathlib import Path
import warnings
warnings.filterwarnings('ignore')

plt.style.use('seaborn-v0_8-darkgrid')

class AudioFilterGUI:

    
    def __init__(self, root):
        self.root = root
        self.root.title("🎵 Audio Filter - Digital Signal Processing")
        self.root.geometry("1500x950")
        self.root.minsize(1200, 800)
        

        try:
            self.root.iconbitmap('icon.ico')
        except:
            pass
        

        self.x = None
        self.Fs = 44100
        self.audio_loaded = False
        self.playing = False
        self.current_file = None
        

        self.x_noisy = None
        self.y_final = None
        

        self.configure_styles()
        

        self.create_widgets()
        

        self.load_test_tone()
        

        self.bind_shortcuts()
        
    def configure_styles(self):
        style = ttk.Style()
        style.theme_use('clam')
        
        style.configure('Accent.TButton', 
                       background='#4CAF50', 
                       foreground='white',
                       font=('Arial', 10, 'bold'),
                       padding=10)
        
        style.configure('Play.TButton',
                       background='#2196F3',
                       foreground='white',
                       font=('Arial', 9))
        
        style.configure('Stop.TButton',
                       background='#f44336',
                       foreground='white',
                       font=('Arial', 9))
        
    def bind_shortcuts(self):
        """Bind keyboard shortcuts"""
        self.root.bind('<Control-o>', lambda e: self.load_audio_file())
        self.root.bind('<Control-p>', lambda e: self.process_audio())
        self.root.bind('<Control-t>', lambda e: self.load_test_tone())
        self.root.bind('<space>', lambda e: self.stop_audio())
        self.root.bind('<Escape>', lambda e: self.stop_audio())
        
    def create_widgets(self):

        main_container = ttk.Frame(self.root)
        main_container.pack(fill=tk.BOTH, expand=True, padx=5, pady=5)
        

        control_panel = ttk.Frame(main_container)
        control_panel.pack(side=tk.TOP, fill=tk.X, pady=(0, 5))
        

        self.create_file_controls(control_panel)
        

        self.create_filter_controls(control_panel)
        

        self.create_playback_controls(control_panel)
        

        plot_container = ttk.Frame(main_container)
        plot_container.pack(side=tk.TOP, fill=tk.BOTH, expand=True)
        
        self.plot_frame = ttk.Frame(plot_container)
        self.plot_frame.pack(fill=tk.BOTH, expand=True)
        

        self.create_status_bar(main_container)
        
    def create_file_controls(self, parent):

        file_frame = ttk.LabelFrame(parent, text="📁 Audio Source", padding="8")
        file_frame.pack(side=tk.LEFT, padx=5)
        
        btn_frame = ttk.Frame(file_frame)
        btn_frame.pack()
        
        ttk.Button(btn_frame, text="📂 Load File (Ctrl+O)", 
                   command=self.load_audio_file,
                   width=20).pack(side=tk.TOP, pady=2)
        
        ttk.Button(btn_frame, text="🎵 Test Tone (Ctrl+T)", 
                   command=self.load_test_tone,
                   width=20).pack(side=tk.TOP, pady=2)
        
        ttk.Button(btn_frame, text="💾 Export Filtered", 
                   command=self.export_audio,
                   width=20).pack(side=tk.TOP, pady=2)
        
    def create_filter_controls(self, parent):

        param_frame = ttk.LabelFrame(parent, text="⚙️ Filter Parameters", padding="8")
        param_frame.pack(side=tk.LEFT, padx=5, fill=tk.X, expand=True)
        

        row = 0
        ttk.Label(param_frame, text="Noise Level:", 
                 font=('Arial', 9, 'bold')).grid(row=row, column=0, sticky=tk.W, padx=5, pady=3)
        
        self.noise_var = tk.DoubleVar(value=0.05)
        noise_frame = ttk.Frame(param_frame)
        noise_frame.grid(row=row, column=1, sticky=tk.EW, padx=5)
        
        self.noise_slider = ttk.Scale(noise_frame, from_=0.001, to=0.5, 
                                       variable=self.noise_var, orient=tk.HORIZONTAL)
        self.noise_slider.pack(side=tk.LEFT, fill=tk.X, expand=True)
        
        self.noise_label = ttk.Label(noise_frame, text="0.050", width=6,
                                     font=('Courier', 9))
        self.noise_label.pack(side=tk.LEFT, padx=5)
        
        self.noise_var.trace('w', lambda *args: self.update_noise_label())
        

        row += 1
        ttk.Label(param_frame, text="Digital Cutoff (Hz):", 
                 font=('Arial', 9, 'bold')).grid(row=row, column=0, sticky=tk.W, padx=5, pady=3)
        
        self.cutoff_var = tk.DoubleVar(value=5000)
        cutoff_frame = ttk.Frame(param_frame)
        cutoff_frame.grid(row=row, column=1, sticky=tk.EW, padx=5)
        
        self.cutoff_slider = ttk.Scale(cutoff_frame, from_=500, to=15000, 
                                        variable=self.cutoff_var, orient=tk.HORIZONTAL)
        self.cutoff_slider.pack(side=tk.LEFT, fill=tk.X, expand=True)
        
        self.cutoff_label = ttk.Label(cutoff_frame, text="5000", width=6,
                                      font=('Courier', 9))
        self.cutoff_label.pack(side=tk.LEFT, padx=5)
        
        self.cutoff_var.trace('w', lambda *args: self.update_cutoff_label())
        

        row += 1
        ttk.Label(param_frame, text="Filter Order:", 
                 font=('Arial', 9, 'bold')).grid(row=row, column=0, sticky=tk.W, padx=5, pady=3)
        
        self.order_var = tk.IntVar(value=5)
        order_frame = ttk.Frame(param_frame)
        order_frame.grid(row=row, column=1, sticky=tk.EW, padx=5)
        
        self.order_slider = ttk.Scale(order_frame, from_=1, to=10, 
                                       variable=self.order_var, orient=tk.HORIZONTAL)
        self.order_slider.pack(side=tk.LEFT, fill=tk.X, expand=True)
        
        self.order_label = ttk.Label(order_frame, text="5", width=6,
                                     font=('Courier', 9))
        self.order_label.pack(side=tk.LEFT, padx=5)
        
        self.order_var.trace('w', lambda *args: self.update_order_label())
        

        row += 1
        ttk.Button(param_frame, text="🔄 Process Audio (Ctrl+P)", 
                   command=self.process_audio, 
                   style='Accent.TButton').grid(row=row, column=0, columnspan=2, pady=10, sticky=tk.EW, padx=5)
        
        param_frame.columnconfigure(1, weight=1)
        
    def create_playback_controls(self, parent):

        playback_frame = ttk.LabelFrame(parent, text="🔊 Playback", padding="8")
        playback_frame.pack(side=tk.LEFT, padx=5)
        
        ttk.Button(playback_frame, text="▶ Original", 
                   command=lambda: self.play_audio('original'),
                   style='Play.TButton',
                   width=12).pack(pady=2)
        
        ttk.Button(playback_frame, text="▶ Noisy", 
                   command=lambda: self.play_audio('noisy'),
                   style='Play.TButton',
                   width=12).pack(pady=2)
        
        ttk.Button(playback_frame, text="▶ Filtered", 
                   command=lambda: self.play_audio('filtered'),
                   style='Play.TButton',
                   width=12).pack(pady=2)
        
        ttk.Separator(playback_frame, orient=tk.HORIZONTAL).pack(fill=tk.X, pady=5)
        
        ttk.Button(playback_frame, text="⏹ Stop (Space)", 
                   command=self.stop_audio,
                   style='Stop.TButton',
                   width=12).pack(pady=2)
        
    def create_status_bar(self, parent):

        status_frame = ttk.Frame(parent, relief=tk.SUNKEN, borderwidth=1)
        status_frame.pack(side=tk.BOTTOM, fill=tk.X, pady=(5, 0))
        
        self.status_label = ttk.Label(status_frame, text="Ready | No audio loaded", 
                                      font=('Arial', 9))
        self.status_label.pack(side=tk.LEFT, padx=10, pady=3)
        
        self.snr_label = ttk.Label(status_frame, text="SNR: --", 
                                   font=('Arial', 9, 'bold'))
        self.snr_label.pack(side=tk.RIGHT, padx=10, pady=3)
        
    def update_noise_label(self):

        self.noise_label.config(text=f"{self.noise_var.get():.3f}")
        
    def update_cutoff_label(self):

        self.cutoff_label.config(text=f"{int(self.cutoff_var.get())}")
        
    def update_order_label(self):

        self.order_label.config(text=f"{int(self.order_var.get())}")
        
    def load_audio_file(self):

        filename = filedialog.askopenfilename(
            title="Select Audio File",
            filetypes=[
                ("Audio Files", "*.mp3 *.wav *.flac *.ogg *.m4a"),
                ("MP3 Files", "*.mp3"),
                ("WAV Files", "*.wav"),
                ("FLAC Files", "*.flac"),
                ("All Files", "*.*")
            ]
        )
        
        if not filename:
            return
            
        try:
            self.status_label.config(text="Loading audio file...")
            self.root.update()
            
            self.x, self.Fs = librosa.load(filename, sr=self.Fs)
            self.audio_loaded = True
            self.current_file = Path(filename).name
            
            duration = len(self.x) / self.Fs
            file_size = Path(filename).stat().st_size / (1024 * 1024)  # MB
            
            self.status_label.config(
                text=f"✅ Loaded: {self.current_file} | Duration: {duration:.2f}s | "
                     f"Sample Rate: {self.Fs}Hz | Size: {file_size:.2f}MB"
            )
            
            self.process_audio()
            
        except Exception as e:
            messagebox.showerror("Error", f"Could not load audio file:\n\n{str(e)}")
            self.status_label.config(text=f"❌ Error loading file")
    
    def load_test_tone(self):

        try:
            t = np.linspace(0, 5, 5 * self.Fs, endpoint=False)
            
            # Create complex test signal with multiple frequencies
            self.x = (0.3 * np.sin(2 * np.pi * 440 * t) +      # A4
                     0.2 * np.sin(2 * np.pi * 880 * t) +      # A5
                     0.15 * np.sin(2 * np.pi * 1320 * t))     # E6
            
            self.audio_loaded = True
            self.current_file = "Test Tone"
            
            self.status_label.config(
                text="✅ Test tone generated: 440Hz + 880Hz + 1320Hz | Duration: 5.00s"
            )
            
            self.process_audio()
            
        except Exception as e:
            messagebox.showerror("Error", f"Could not generate test tone:\n\n{str(e)}")
    
    def design_butterworth_filter(self, cutoff_freq, sample_rate, order=5):

        normalized_cutoff = cutoff_freq / (sample_rate / 2)
        normalized_cutoff = np.clip(normalized_cutoff, 0.001, 0.999)
        b, a = butter(order, normalized_cutoff, btype='low', analog=False)
        return b, a
    
    def process_audio(self):

        if not self.audio_loaded:
            messagebox.showwarning("Warning", "Please load an audio file first!")
            return
        
        try:

            noise_level = self.noise_var.get()
            digital_cutoff_freq = self.cutoff_var.get()
            filter_order = int(self.order_var.get())
            
            self.status_label.config(text="⏳ Processing audio...")
            self.root.update()
            

            noise = noise_level * np.random.randn(len(self.x))
            self.x_noisy = self.x + noise
            

            signal_power = np.mean(self.x**2)
            noise_power = np.mean(noise**2)
            snr_db = 10 * np.log10(signal_power / noise_power) if noise_power > 0 else np.inf
            

            nyquist_freq = self.Fs / 2
            if digital_cutoff_freq >= nyquist_freq:
                y_filtered_digital = self.x_noisy
                filter_applied = False
            else:
                b, a = self.design_butterworth_filter(digital_cutoff_freq, self.Fs, order=filter_order)
                y_filtered_digital = lfilter(b, a, self.x_noisy)
                filter_applied = True
            

            analog_cutoff = 4000
            b_analog, a_analog = self.design_butterworth_filter(analog_cutoff, self.Fs, order=filter_order)
            self.y_final = lfilter(b_analog, a_analog, y_filtered_digital)
            

            N = len(self.x)
            freq_vector = np.fft.fftfreq(N, 1/self.Fs)
            X_noisy_freq = np.fft.fft(self.x_noisy)
            Y_digital_freq = np.fft.fft(y_filtered_digital)
            Y_final_freq = np.fft.fft(self.y_final)
            

            self.snr_label.config(text=f"SNR: {snr_db:.1f} dB")
            

            if filter_applied:
                self.plot_results(freq_vector, N, X_noisy_freq, Y_digital_freq, Y_final_freq,
                                 digital_cutoff_freq, analog_cutoff, filter_order, snr_db,
                                 b, a, nyquist_freq)
            else:
                self.plot_results(freq_vector, N, X_noisy_freq, Y_digital_freq, Y_final_freq,
                                 digital_cutoff_freq, analog_cutoff, filter_order, snr_db,
                                 None, None, nyquist_freq)
            
            self.status_label.config(text=f"✅ Processing complete | SNR: {snr_db:.1f} dB")
            
        except Exception as e:
            messagebox.showerror("Error", f"Error processing audio:\n\n{str(e)}")
            self.status_label.config(text="❌ Processing failed")
    
    def plot_results(self, freq_vector, N, X_noisy_freq, Y_digital_freq, Y_final_freq,
                     digital_cutoff_freq, analog_cutoff, filter_order, snr_db, b, a, nyquist_freq):

        

        for widget in self.plot_frame.winfo_children():
            widget.destroy()
        

        fig = plt.figure(figsize=(15, 10))
        fig.patch.set_facecolor('#f0f0f0')
        

        ax1 = plt.subplot(3, 1, 1)
        ax1.set_facecolor('#ffffff')
        
        plt.plot(freq_vector[:N//2] / 1000,
                 20 * np.log10(np.abs(X_noisy_freq[:N//2]) + 1e-10),
                 label='Noisy Signal', alpha=0.6, linewidth=1.5, color='orange')
        
        plt.plot(freq_vector[:N//2] / 1000,
                 20 * np.log10(np.abs(Y_digital_freq[:N//2]) + 1e-10),
                 label='After Digital Filter', alpha=0.8, linewidth=2, color='blue')
        
        plt.plot(freq_vector[:N//2] / 1000,
                 20 * np.log10(np.abs(Y_final_freq[:N//2]) + 1e-10),
                 label='Final Output (with DAC Filter)', linewidth=2.5, color='red')
        
        plt.axvline(x=digital_cutoff_freq/1000, color='green', linestyle='--',
                    linewidth=2.5, label=f'Digital Cutoff: {digital_cutoff_freq:.0f} Hz', alpha=0.7)
        
        plt.axvline(x=analog_cutoff/1000, color='purple', linestyle='--',
                    linewidth=2.5, label=f'DAC Cutoff: {analog_cutoff} Hz', alpha=0.7)
        
        plt.title(f'Frequency Spectrum Analysis (SNR: {snr_db:.1f} dB)', 
                 fontsize=14, fontweight='bold', pad=15)
        plt.xlabel('Frequency (kHz)', fontsize=11, fontweight='bold')
        plt.ylabel('Magnitude (dB)', fontsize=11, fontweight='bold')
        plt.xlim(0, 15)
        plt.ylim(-80, np.max(20 * np.log10(np.abs(X_noisy_freq[:N//2]) + 1e-10)) + 10)
        plt.legend(loc='upper right', fontsize=9, framealpha=0.9)
        plt.grid(True, alpha=0.3, linestyle='--')
        

        ax2 = plt.subplot(3, 1, 2)
        ax2.set_facecolor('#ffffff')
        
        if b is not None and a is not None and digital_cutoff_freq < nyquist_freq:
            w, h = freqz(b, a, worN=8000, fs=self.Fs)
            plt.plot(w / 1000, 20 * np.log10(abs(h) + 1e-10), 'b', linewidth=2.5,
                     label=f'Butterworth Filter (Order {filter_order})')
            
            plt.axvline(x=digital_cutoff_freq/1000, color='green', linestyle='--',
                        linewidth=2.5, label=f'Cutoff: {digital_cutoff_freq:.0f} Hz', alpha=0.7)
            
            plt.axhline(y=-3, color='red', linestyle=':', linewidth=2,
                        label='-3 dB Line', alpha=0.7)
            
            plt.title('Digital Filter Frequency Response', fontsize=14, fontweight='bold', pad=15)
            plt.xlabel('Frequency (kHz)', fontsize=11, fontweight='bold')
            plt.ylabel('Magnitude (dB)', fontsize=11, fontweight='bold')
            plt.xlim(0, 15)
            plt.ylim(-60, 5)
            plt.legend(loc='upper right', fontsize=9, framealpha=0.9)
            plt.grid(True, alpha=0.3, linestyle='--')
        else:
            plt.text(0.5, 0.5, 'No Digital Filter Applied\n(Cutoff ≥ Nyquist Frequency)', 
                    ha='center', va='center', transform=ax2.transAxes,
                    fontsize=14, fontweight='bold', color='gray')
            plt.axis('off')
        

        ax3 = plt.subplot(3, 1, 3)
        ax3.set_facecolor('#ffffff')
        
        start_time = 0.5
        end_time = 0.6
        start_sample = int(start_time * self.Fs)
        end_sample = int(end_time * self.Fs)
        
        if end_sample > len(self.x):
            start_sample = 0
            end_sample = min(int(0.1 * self.Fs), len(self.x))
            start_time = 0
            end_time = end_sample / self.Fs
        
        t_zoom = np.linspace(start_time, end_time, end_sample - start_sample)
        
        plt.plot(t_zoom, self.x[start_sample:end_sample],
                 label='Original Signal', linewidth=2, alpha=0.8, color='green')
        
        plt.plot(t_zoom, self.x_noisy[start_sample:end_sample],
                 label='Noisy Signal', alpha=0.5, linewidth=1.5, color='orange')
        
        plt.plot(t_zoom, self.y_final[start_sample:end_sample],
                 label='Final Filtered Output', linewidth=2.5, color='red')
        
        plt.title('Time Domain Waveform Comparison', fontsize=14, fontweight='bold', pad=15)
        plt.xlabel('Time (s)', fontsize=11, fontweight='bold')
        plt.ylabel('Amplitude', fontsize=11, fontweight='bold')
        plt.legend(loc='upper right', fontsize=9, framealpha=0.9)
        plt.grid(True, alpha=0.3, linestyle='--')
        
        plt.tight_layout(pad=2.0)
        

        canvas = FigureCanvasTkAgg(fig, master=self.plot_frame)
        canvas.draw()
        

        toolbar_frame = ttk.Frame(self.plot_frame)
        toolbar_frame.pack(side=tk.BOTTOM, fill=tk.X)
        
        toolbar = NavigationToolbar2Tk(canvas, toolbar_frame)
        toolbar.update()
        
        canvas.get_tk_widget().pack(side=tk.TOP, fill=tk.BOTH, expand=True)
    
    def play_audio(self, audio_type):

        if not self.audio_loaded:
            messagebox.showwarning("Warning", "Please load an audio file first!")
            return
        
        self.stop_audio()
        
        try:
            if audio_type == 'original':
                audio_data = self.x
                label = "Original"
            elif audio_type == 'noisy':
                if self.x_noisy is None:
                    messagebox.showinfo("Info", "Please process audio first!")
                    return
                audio_data = self.x_noisy
                label = "Noisy"
            elif audio_type == 'filtered':
                if self.y_final is None:
                    messagebox.showinfo("Info", "Please process audio first!")
                    return
                audio_data = self.y_final
                label = "Filtered"
            
            audio_data = np.clip(audio_data, -1.0, 1.0)
            
            def play_thread():
                self.playing = True
                old_status = self.status_label.cget("text")
                self.status_label.config(text=f"🔊 Playing {label} audio...")
                
                sd.play(audio_data, self.Fs)
                sd.wait()
                
                self.playing = False
                self.status_label.config(text=old_status)
            
            threading.Thread(target=play_thread, daemon=True).start()
            
        except Exception as e:
            messagebox.showerror("Error", f"Could not play audio:\n\n{str(e)}")
    
    def stop_audio(self):

        if self.playing:
            sd.stop()
            self.playing = False
            self.status_label.config(text=self.status_label.cget("text").replace("🔊 Playing", "⏹ Stopped"))
    
    def export_audio(self):

        if self.y_final is None:
            messagebox.showwarning("Warning", "Please process audio first!")
            return
        
        filename = filedialog.asksaveasfilename(
            title="Save Filtered Audio",
            defaultextension=".wav",
            filetypes=[
                ("WAV Files", "*.wav"),
                ("All Files", "*.*")
            ]
        )
        
        if filename:
            try:
                import soundfile as sf
                sf.write(filename, self.y_final, self.Fs)
                messagebox.showinfo("Success", f"Audio saved successfully to:\n{filename}")
            except ImportError:
                messagebox.showerror("Error", "soundfile library not installed.\nInstall it with: pip install soundfile")
            except Exception as e:
                messagebox.showerror("Error", f"Could not save audio:\n\n{str(e)}")

def main():

    root = tk.Tk()
    app = AudioFilterGUI(root)
    
    # Center window on screen
    root.update_idletasks()
    width = root.winfo_width()
    height = root.winfo_height()
    x = (root.winfo_screenwidth() // 2) - (width // 2)
    y = (root.winfo_screenheight() // 2) - (height // 2)
    root.geometry(f'{width}x{height}+{x}+{y}')
    
    root.mainloop()

if __name__ == "__main__":
    main()