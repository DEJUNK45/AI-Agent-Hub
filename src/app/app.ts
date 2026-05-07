import { Component, signal, effect, ViewChild, ElementRef, AfterViewChecked, ChangeDetectionStrategy, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';

// --- MOCK DATA ---
interface Agent {
  id: string;
  name: string;
  desc: string;
  type: string;
}

export interface ChatMessageFeedback {
  rating: 'up' | 'down' | null;
  comment: string;
  showForm: boolean;
  submitted: boolean;
}

export interface ChatMessage {
  id: number;
  role: string;
  text: string;
  feedback?: ChatMessageFeedback;
}

interface Industry {
  id: string;
  name: string;
  icon: string;
  color: string;
  lightBg: string;
  textColor: string;
  borderColor: string;
  agents: Agent[];
}

const INDUSTRIES: Record<string, Industry> = {
  banking: {
    id: 'banking',
    name: 'Perbankan',
    icon: 'business',
    color: 'bg-blue-500',
    lightBg: 'bg-blue-50',
    textColor: 'text-blue-600',
    borderColor: 'border-blue-500',
    agents: [
      { id: 'cs', name: 'Customer Support AI', desc: 'Cek saldo, mutasi, & info layanan', type: 'chat' },
      { id: 'fraud', name: 'Fraud Detection', desc: 'Analisis transaksi mencurigakan', type: 'analytics' },
      { id: 'advisor', name: 'Financial Advisor', desc: 'Rekomendasi investasi & kredit', type: 'chat' }
    ]
  },
  insurance: {
    id: 'insurance',
    name: 'Asuransi',
    icon: 'verified_user',
    color: 'bg-emerald-500',
    lightBg: 'bg-emerald-50',
    textColor: 'text-emerald-600',
    borderColor: 'border-emerald-500',
    agents: [
      { id: 'claim', name: 'Auto Claim AI', desc: 'Proses & verifikasi dokumen klaim', type: 'chat' },
      { id: 'risk', name: 'Risk Scoring', desc: 'Penilaian risiko nasabah baru', type: 'analytics' }
    ]
  },
  education: {
    id: 'education',
    name: 'Pendidikan',
    icon: 'school',
    color: 'bg-purple-500',
    lightBg: 'bg-purple-50',
    textColor: 'text-purple-600',
    borderColor: 'border-purple-500',
    agents: [
      { id: 'tutor', name: 'AI Tutor Interaktif', desc: 'Asisten belajar untuk siswa', type: 'chat' },
      { id: 'admin', name: 'Akademik Admin', desc: 'Jadwal, nilai, & auto-grading', type: 'chat' }
    ]
  },
  logistics: {
    id: 'logistics',
    name: 'Logistik',
    icon: 'local_shipping',
    color: 'bg-orange-500',
    lightBg: 'bg-orange-50',
    textColor: 'text-orange-600',
    borderColor: 'border-orange-500',
    agents: [
      { id: 'track', name: 'Shipment Tracker', desc: 'Lacak pengiriman real-time', type: 'chat' },
      { id: 'route', name: 'Route Optimizer', desc: 'Efisiensi jalur distribusi', type: 'analytics' }
    ]
  }
};

const MOCK_METRICS = [
  { title: 'Total Interaksi AI', value: '124,500', change: '+12.5%', icon: 'forum' },
  { title: 'Efisiensi Waktu (Jam)', value: '8,430', change: '+5.2%', icon: 'show_chart' },
  { title: 'Estimasi Penghematan', value: 'Rp 450M', change: '+18.1%', icon: 'attach_money' },
  { title: 'Active Users (B2C)', value: '45,210', change: '+2.4%', icon: 'group' },
];

@Component({
  selector: 'app-nav-item',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <li class="px-3 mb-1">
      <button 
        (click)="clicked.emit()"
        [class]="'w-full flex items-center px-3 py-2 rounded-lg text-sm font-medium transition-colors ' + 
          (isActive() ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900')"
      >
        <mat-icon [class]="'mr-3 ' + (isActive() ? 'text-indigo-600' : 'text-slate-400')">{{ icon() }}</mat-icon>
        {{ label() }}
      </button>
    </li>
  `
})
export class NavItem {
  icon = input.required<string>();
  label = input.required<string>();
  isActive = input.required<boolean>();
  clicked = output<void>();
}

@Component({
  selector: 'app-progress-row',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div>
      <div class="flex justify-between text-sm mb-1">
        <span class="font-medium text-slate-700">{{ label() }}</span>
        <span class="text-slate-500">{{ value() }}%</span>
      </div>
      <div class="w-full bg-slate-100 rounded-full h-2">
        <div [class]="color() + ' h-2 rounded-full'" [style.width.%]="value()"></div>
      </div>
    </div>
  `
})
export class ProgressRow {
  label = input.required<string>();
  value = input.required<number>();
  color = input.required<string>();
}

@Component({
  selector: 'app-status-item',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <li class="flex items-center justify-between">
      <span class="text-sm font-medium text-slate-700">{{ label() }}</span>
      <div class="flex items-center">
        <span [class]="'w-2 h-2 rounded-full mr-2 ' + (warning() ? 'bg-amber-400 animate-pulse' : 'bg-emerald-500')"></span>
        <span class="text-xs font-semibold text-slate-500">{{ status() }}</span>
      </div>
    </li>
  `
})
export class StatusItem {
  label = input.required<string>();
  status = input.required<string>();
  warning = input<boolean>(false);
}

@Component({
  selector: 'app-dashboard-view',
  standalone: true,
  imports: [CommonModule, MatIconModule, ProgressRow, StatusItem],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="max-w-6xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div class="flex justify-between items-center">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Platform Overview</h1>
          <p class="text-slate-500 mt-1">Ringkasan performa AI Agent di seluruh industri.</p>
        </div>
        <button 
          (click)="exportToCSV()"
          class="flex items-center px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors shadow-sm text-sm font-medium"
        >
          <mat-icon class="mr-2 !w-4 !h-4 !text-[16px]">download</mat-icon>
          Export CSV
        </button>
      </div>

      <!-- METRICS GRID -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        @for (metric of metrics; track metric.title) {
          <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div class="flex justify-between items-start mb-4">
              <div class="p-2 bg-indigo-50 text-indigo-600 rounded-lg flex items-center justify-center">
                <mat-icon>{{ metric.icon }}</mat-icon>
              </div>
              <span class="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full flex items-center">
                <mat-icon class="!w-3 !h-3 !text-[12px] mr-1">trending_up</mat-icon>
                {{ metric.change }}
              </span>
            </div>
            <h3 class="text-slate-500 text-sm font-medium">{{ metric.title }}</h3>
            <p class="text-2xl font-bold text-slate-900 mt-1">{{ metric.value }}</p>
          </div>
        }
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
        <!-- CHART MOCKUP -->
        <div class="bg-white p-6 rounded-xl border border-slate-200 shadow-sm lg:col-span-2">
          <h3 class="text-lg font-semibold text-slate-800 mb-4">Distribusi Penggunaan Agent</h3>
          <div class="space-y-4">
            <app-progress-row label="Perbankan (Customer Support, Fraud)" [value]="85" color="bg-blue-500" />
            <app-progress-row label="Logistik (Tracking, Routing)" [value]="65" color="bg-orange-500" />
            <app-progress-row label="Asuransi (Claim, Scoring)" [value]="45" color="bg-emerald-500" />
            <app-progress-row label="Pendidikan (Tutor, Admin)" [value]="30" color="bg-purple-500" />
          </div>
        </div>

        <!-- SYSTEM STATUS -->
        <div class="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <h3 class="text-lg font-semibold text-slate-800 mb-4">Status API & Integrasi</h3>
          <ul class="space-y-4">
            <app-status-item label="Core Banking API" status="Online" />
            <app-status-item label="Insurance Policy Sys" status="Online" />
            <app-status-item label="LMS Education" status="Syncing" [warning]="true" />
            <app-status-item label="ERP Logistics" status="Online" />
            <app-status-item label="OpenAI API" status="Online" />
          </ul>
        </div>
      </div>
    </div>
  `
})
export class DashboardView {
  metrics = MOCK_METRICS;

  exportToCSV() {
    const headers = ['Title', 'Value', 'Change', 'Icon'];
    const rows = this.metrics.map(m => [
      `"${m.title}"`,
      `"${m.value}"`,
      `"${m.change}"`,
      `"${m.icon}"`
    ]);
    
    const csvContent = headers.join(",") + "\n"
      + rows.map(e => e.join(",")).join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "metrics_report.csv");
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}

@Component({
  selector: 'app-chat-interface',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Chat Header -->
    <div class="flex items-center px-6 py-4 border-b border-slate-200">
      <div [class]="'w-10 h-10 rounded-full flex items-center justify-center mr-3 ' + industryColor()">
        <mat-icon class="text-white">smart_toy</mat-icon>
      </div>
      <div>
        <h3 class="font-bold text-slate-800">{{ agent().name }}</h3>
        <div class="flex items-center">
          <span class="w-2 h-2 rounded-full bg-emerald-500 mr-2"></span>
          <span class="text-xs text-slate-500">Online & Terhubung ke API</span>
        </div>
      </div>
    </div>

    <!-- Messages Area -->
    <div class="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50">
      @for (msg of messages(); track msg.id) {
        <div [class]="'flex ' + (msg.role === 'user' ? 'justify-end' : 'justify-start')">
          <div [class]="'flex max-w-[80%] ' + (msg.role === 'user' ? 'flex-row-reverse' : 'flex-row')">
            
            <!-- Avatar -->
            <div [class]="'flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ' + 
              (msg.role === 'user' ? 'bg-slate-800 ml-3' : industryColor() + ' mr-3')">
              <mat-icon class="text-white !w-4 !h-4 !text-[16px]">{{ msg.role === 'user' ? 'person' : 'smart_toy' }}</mat-icon>
            </div>

            <!-- Bubble and Feedback Container -->
            <div class="flex flex-col max-w-full">
              <div [class]="'p-4 rounded-2xl text-sm leading-relaxed ' + 
                (msg.role === 'user' 
                  ? 'bg-slate-800 text-white rounded-tr-none' 
                  : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none shadow-sm')">
                <span [innerHTML]="parseMarkdown(msg.text)"></span>
              </div>
              
              @if (msg.role === 'ai') {
                <div class="flex items-center gap-1 mt-1 ml-1">
                  <button 
                    (click)="rateMessage(msg.id, 'up')"
                    [class]="'p-1 rounded-md transition-colors ' + (msg.feedback?.rating === 'up' ? 'text-emerald-600 bg-emerald-50' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100')"
                    title="Good response"
                  >
                    <mat-icon class="!w-4 !h-4 !text-[16px]">thumb_up</mat-icon>
                  </button>
                  <button 
                    (click)="rateMessage(msg.id, 'down')"
                    [class]="'p-1 rounded-md transition-colors ' + (msg.feedback?.rating === 'down' ? 'text-red-600 bg-red-50' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100')"
                    title="Bad response"
                  >
                    <mat-icon class="!w-4 !h-4 !text-[16px]">thumb_down</mat-icon>
                  </button>
                  @if (msg.feedback?.rating && !msg.feedback?.showForm && !msg.feedback?.submitted) {
                    <button 
                      (click)="openFeedbackForm(msg.id)"
                      class="text-xs text-slate-500 hover:text-indigo-600 ml-2 transition-colors"
                    >
                      Add comment
                    </button>
                  }
                  @if (msg.feedback?.submitted) {
                    <span class="text-xs text-emerald-600 ml-2 flex items-center">
                      <mat-icon class="!w-3 !h-3 !text-[12px] mr-1">check</mat-icon> Feedback saved
                    </span>
                  }
                </div>
                
                @if (msg.feedback?.showForm && !msg.feedback?.submitted) {
                  <div class="mt-2 ml-1 bg-white p-3 rounded-xl border border-slate-200 shadow-sm w-72">
                    <p class="text-xs font-medium text-slate-700 mb-2">Provide additional feedback</p>
                    <textarea 
                      [ngModel]="msg.feedback?.comment"
                      (ngModelChange)="updateFeedbackComment(msg.id, $event)"
                      class="w-full text-sm p-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none h-16"
                      placeholder="What could be improved?"
                    ></textarea>
                    <div class="flex justify-end mt-2 gap-2">
                      <button 
                        (click)="closeFeedbackForm(msg.id)"
                        class="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md transition-colors"
                      >
                        Cancel
                      </button>
                      <button 
                        (click)="submitFeedback(msg.id)"
                        class="px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-md transition-colors"
                      >
                        Submit
                      </button>
                    </div>
                  </div>
                }
              }
            </div>
          </div>
        </div>
      }
      
      @if (isTyping()) {
        <div class="flex justify-start">
          <div class="flex max-w-[80%] flex-row">
            <div [class]="'flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center mr-3 ' + industryColor()">
              <mat-icon class="text-white !w-4 !h-4 !text-[16px]">smart_toy</mat-icon>
            </div>
            <div class="bg-white border border-slate-200 p-4 rounded-2xl rounded-tl-none shadow-sm flex items-center space-x-2">
              <div class="w-2 h-2 bg-slate-300 rounded-full animate-bounce"></div>
              <div class="w-2 h-2 bg-slate-300 rounded-full animate-bounce" style="animation-delay: 0.2s"></div>
              <div class="w-2 h-2 bg-slate-300 rounded-full animate-bounce" style="animation-delay: 0.4s"></div>
            </div>
          </div>
        </div>
      }
      <div #messagesEnd></div>
    </div>

    <!-- Input Area -->
    <div class="p-4 bg-white border-t border-slate-200">
      <form (submit)="handleSend($event)" class="relative flex items-center">
        <input
          type="text"
          [ngModel]="input()"
          (ngModelChange)="input.set($event)"
          name="chatInput"
          [placeholder]="'Beri instruksi ke ' + agent().name + '...'"
          class="w-full pl-4 pr-12 py-3 bg-slate-100 border-none rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-sm"
        />
        <button 
          type="submit"
          [disabled]="!input().trim()"
          [class]="'absolute right-2 p-2 rounded-lg transition-colors ' + 
            (input().trim() ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-transparent text-slate-400')"
        >
          <mat-icon class="!w-4 !h-4 !text-[16px]">send</mat-icon>
        </button>
      </form>
      <div class="text-center mt-2">
        <span class="text-[10px] text-slate-400">
          Agent ini difasilitasi oleh LLM & Decision Engine internal. Pastikan tidak memasukkan PII (Personally Identifiable Information) asli.
        </span>
      </div>
    </div>
  `
})
export class ChatInterface implements AfterViewChecked {
  agent = input.required<Agent>();
  industryColor = input.required<string>();
  
  messages = signal<ChatMessage[]>([]);
  input = signal('');
  isTyping = signal(false);

  @ViewChild('messagesEnd') messagesEndRef!: ElementRef;

  constructor() {
    effect(() => {
      const currentAgent = this.agent();
      if (currentAgent) {
        this.messages.set([
          { 
            id: Date.now(), 
            role: 'ai', 
            text: `Halo! Saya adalah **${currentAgent.name}**. Sistem saya telah terhubung dengan database Anda. Ada yang bisa saya bantu analisa atau kerjakan hari ini?` 
          }
        ]);
      }
    }, { allowSignalWrites: true });
  }

  ngAfterViewChecked() {
    this.scrollToBottom();
  }

  scrollToBottom(): void {
    try {
      this.messagesEndRef.nativeElement.scrollIntoView({ behavior: 'smooth' });
    } catch { 
      // ignore error if element is not ready
    }
  }

  parseMarkdown(text: string): string {
    return text.split('**').map((part, index) => 
      index % 2 === 1 ? `<strong class="font-semibold">${part}</strong>` : part
    ).join('');
  }

  handleSend(e: Event) {
    e.preventDefault();
    const currentInput = this.input();
    if (!currentInput.trim()) return;

    const userMsg: ChatMessage = { id: Date.now(), role: 'user', text: currentInput };
    this.messages.update(prev => [...prev, userMsg]);
    this.input.set('');
    this.isTyping.set(true);

    setTimeout(() => {
      let aiResponse = "Saya memproses permintaan Anda berdasarkan protokol sistem.";
      const lowerInput = userMsg.text.toLowerCase();
      const currentAgent = this.agent();
      
      if (currentAgent.id === 'cs') {
        if (lowerInput.includes('saldo')) aiResponse = "Berdasarkan data API Core Banking, saldo rekening nasabah (ID: 0832) saat ini adalah **Rp 14.500.000**. Tidak ada blokir terdeteksi.";
        else if (lowerInput.includes('mutasi')) aiResponse = "Menyiapkan data mutasi 3 bulan terakhir. Saya akan mengirimkan format PDF ke email nasabah terdaftar secara otomatis. Proses selesai.";
      } 
      else if (currentAgent.id === 'fraud') {
        if (lowerInput.includes('cek')) aiResponse = "Menjalankan AI risk assessment... ⚠️ **Peringatan:** Terdeteksi anomali transfer sebesar Rp 50.000.000 ke rekening luar negeri pada pukul 02:00 pagi. Skor risiko: 92/100. Rekomendasi: Blokir sementara.";
        else aiResponse = "Monitoring real-time aktif. Saat ini terdapat 3 transaksi anomali antrean untuk di-review. Ingin saya tampilkan daftarnya?";
      }
      else if (currentAgent.id === 'claim') {
        if (lowerInput.includes('dokumen') || lowerInput.includes('ktp')) aiResponse = "OCR Engine berhasil memverifikasi KTP dan Form RS. Diagnosis ICD-10 sesuai dengan klausul polis B-201. Rekomendasi AI: **Klaim Disetujui**. Meneruskan ke payment gateway...";
      }
      else if (currentAgent.id === 'track') {
        if (lowerInput.includes('resi') || lowerInput.includes('paket')) aiResponse = "Resi JKT-9921: Posisi armada saat ini di Hub Transit Bandung. Terdapat potensi delay 2 jam karena cuaca buruk (berdasarkan data BMKG API). Estimasi tiba berubah menjadi 19:00 WIB. Auto-notifikasi ke pelanggan telah dikirim.";
      }
      else if (currentAgent.id === 'tutor') {
         if (lowerInput.includes('materi')) aiResponse = "Tentu! Saya telah men-generate kuis interaktif 10 soal pilihan ganda tentang 'Kalkulus Dasar' berdasarkan modul bab 3. Kuis sudah didistribusikan ke LMS siswa.";
      }

      this.messages.update(prev => [...prev, { id: Date.now() + 1, role: 'ai', text: aiResponse }]);
      this.isTyping.set(false);
    }, 1500);
  }

  rateMessage(id: number, rating: 'up' | 'down') {
    this.messages.update(msgs => msgs.map(msg => {
      if (msg.id === id) {
        const currentRating = msg.feedback?.rating;
        const newRating = currentRating === rating ? null : rating;
        return {
          ...msg,
          feedback: {
            rating: newRating,
            comment: msg.feedback?.comment || '',
            showForm: newRating !== null ? (msg.feedback?.showForm || false) : false,
            submitted: msg.feedback?.submitted || false
          }
        };
      }
      return msg;
    }));
  }

  openFeedbackForm(id: number) {
    this.messages.update(msgs => msgs.map(msg => 
      msg.id === id ? { ...msg, feedback: { ...msg.feedback!, showForm: true } } : msg
    ));
  }

  closeFeedbackForm(id: number) {
    this.messages.update(msgs => msgs.map(msg => 
      msg.id === id ? { ...msg, feedback: { ...msg.feedback!, showForm: false } } : msg
    ));
  }

  updateFeedbackComment(id: number, comment: string) {
    this.messages.update(msgs => msgs.map(msg => 
      msg.id === id ? { ...msg, feedback: { ...msg.feedback!, comment } } : msg
    ));
  }

  submitFeedback(id: number) {
    this.messages.update(msgs => msgs.map(msg => {
      if (msg.id === id) {
        const fb = msg.feedback;
        // Logging feedback details to the console as requested
        console.log('%c AI Response Feedback Received ', 'background: #4f46e5; color: #fff; font-weight: bold; padding: 2px 4px; rounded: 4px;');
        console.log('Message ID:', id);
        console.log('Rating:', fb?.rating === 'up' ? '👍 (Good)' : '👎 (Bad)');
        console.log('Comment:', fb?.comment || '(No comment provided)');
        console.log('Time:', new Date().toLocaleString());

        return { ...msg, feedback: { ...msg.feedback!, showForm: false, submitted: true } };
      }
      return msg;
    }));
  }
}

@Component({
  selector: 'app-industry-workspace',
  standalone: true,
  imports: [CommonModule, MatIconModule, ChatInterface],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (industry(); as ind) {
      <div class="h-full flex flex-col lg:flex-row gap-6 animate-in fade-in duration-300">
        <!-- AGENT SELECTOR (LEFT COLUMN) -->
        <div class="w-full lg:w-1/3 flex flex-col gap-4">
          <div class="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <div class="flex items-center mb-6">
              <div [class]="'p-3 rounded-lg text-white mr-4 ' + ind.color">
                <mat-icon>{{ ind.icon }}</mat-icon>
              </div>
              <div>
                <h2 class="text-xl font-bold text-slate-900">Modul {{ ind.name }}</h2>
                <p class="text-sm text-slate-500">Pilih AI Agent untuk bertugas</p>
              </div>
            </div>

            <div class="space-y-3">
              @for (agent of ind.agents; track agent.id) {
                <div 
                  (click)="selectedAgent.set(agent)"
                  (keydown.enter)="selectedAgent.set(agent)"
                  tabindex="0"
                  [class]="'p-4 rounded-lg border-2 cursor-pointer transition-all ' + 
                    (selectedAgent()?.id === agent.id 
                      ? ind.borderColor + ' ' + ind.lightBg 
                      : 'border-slate-100 bg-white hover:border-slate-200')"
                >
                  <div class="flex justify-between items-start">
                    <div>
                      <h4 class="font-semibold text-slate-800">{{ agent.name }}</h4>
                      <p class="text-xs text-slate-500 mt-1">{{ agent.desc }}</p>
                    </div>
                    @if (selectedAgent()?.id === agent.id) {
                      <mat-icon [class]="ind.textColor">check_circle</mat-icon>
                    }
                  </div>
                  <div class="mt-3">
                    <span class="text-[10px] uppercase tracking-wider font-bold text-slate-400 bg-slate-100 px-2 py-1 rounded">
                      {{ agent.type === 'chat' ? 'Conversational AI' : 'Analytical AI' }}
                    </span>
                  </div>
                </div>
              }
            </div>
          </div>

          <!-- MINI STATS PER INDUSTRY -->
          <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hidden lg:block">
            <h3 class="text-sm font-semibold text-slate-800 mb-3">Insights Hari Ini</h3>
            <div class="space-y-3 text-sm">
              <div class="flex justify-between">
                <span class="text-slate-500">Akurasi Resolusi</span>
                <span class="font-bold text-slate-700">98.2%</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate-500">Rata-rata Respon</span>
                <span class="font-bold text-slate-700">1.2 detik</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate-500">Tugas Otomatis</span>
                <span class="font-bold text-slate-700">14,203 tasks</span>
              </div>
            </div>
          </div>
        </div>

        <!-- CHAT/WORKSPACE AREA (RIGHT COLUMN) -->
        <div class="w-full lg:w-2/3 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col h-[600px] lg:h-auto">
          @if (selectedAgent(); as agent) {
            <app-chat-interface [agent]="agent" [industryColor]="ind.color" />
          }
        </div>
      </div>
    }
  `
})
export class IndustryWorkspace {
  industry = input<Industry>();
  selectedAgent = signal<Agent | null>(null);

  constructor() {
    effect(() => {
      const currentIndustry = this.industry();
      if (currentIndustry && currentIndustry.agents.length > 0) {
        this.selectedAgent.set(currentIndustry.agents[0]);
      }
    }, { allowSignalWrites: true });
  }
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, MatIconModule, NavItem, DashboardView, IndustryWorkspace],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex h-screen bg-slate-50 font-sans text-slate-800">
      <!-- SIDEBAR -->
      <aside class="w-64 bg-white border-r border-slate-200 flex flex-col hidden md:flex">
        <div class="h-16 flex items-center px-6 border-b border-slate-200">
          <div class="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center mr-3">
            <mat-icon class="text-white !w-5 !h-5 !text-[20px]">smart_toy</mat-icon>
          </div>
          <span class="font-bold text-lg tracking-tight text-slate-900">AI Agent Hub</span>
        </div>

        <nav class="flex-1 overflow-y-auto py-4">
          <div class="px-4 mb-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Menu Utama
          </div>
          <ul>
            <app-nav-item 
              icon="dashboard" 
              label="Dashboard" 
              [isActive]="activeTab() === 'dashboard'" 
              (clicked)="handleTabChange('dashboard')"
            />
          </ul>

          <div class="px-4 mt-6 mb-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Industry Modules
          </div>
          <ul>
            @for (ind of industriesList; track ind.id) {
              <app-nav-item 
                [icon]="ind.icon" 
                [label]="ind.name" 
                [isActive]="activeTab() === ind.id" 
                (clicked)="handleTabChange(ind.id)"
              />
            }
          </ul>
        </nav>

        <div class="p-4 border-t border-slate-200">
          <button class="flex items-center text-slate-500 hover:text-slate-800 transition-colors w-full px-2 py-2 rounded-md hover:bg-slate-100">
            <mat-icon class="mr-3">settings</mat-icon>
            <span class="text-sm font-medium">Pengaturan</span>
          </button>
        </div>
      </aside>

      <!-- MAIN CONTENT AREA -->
      <main class="flex-1 flex flex-col h-screen overflow-hidden">
        <!-- HEADER -->
        <header class="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0">
          <div class="flex items-center bg-slate-100 px-3 py-1.5 rounded-md w-64">
            <mat-icon class="text-slate-400 mr-2 !w-4 !h-4 !text-[16px]">search</mat-icon>
            <input 
              type="text" 
              placeholder="Cari agent, metrik, data..." 
              class="bg-transparent border-none focus:outline-none text-sm w-full"
            />
          </div>
          <div class="flex items-center space-x-4">
            <button class="relative p-2 text-slate-400 hover:text-slate-600 transition-colors">
              <mat-icon>notifications</mat-icon>
              <span class="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full"></span>
            </button>
            <div class="flex items-center border-l border-slate-200 pl-4">
              <div class="w-8 h-8 bg-indigo-100 text-indigo-700 rounded-full flex items-center justify-center font-bold text-sm">
                AD
              </div>
              <span class="ml-2 text-sm font-medium hidden sm:block">Admin Enterprise</span>
            </div>
          </div>
        </header>

        <!-- DYNAMIC CONTENT -->
        <div class="flex-1 overflow-auto p-6">
          @if (activeTab() === 'dashboard') {
            <app-dashboard-view />
          } @else {
            <app-industry-workspace [industry]="activeIndustry()" />
          }
        </div>
      </main>
    </div>
  `
})
export class App {
  activeTab = signal('dashboard');
  activeIndustry = signal<Industry | undefined>(undefined);
  
  industriesList = Object.values(INDUSTRIES);

  handleTabChange(tabId: string) {
    this.activeTab.set(tabId);
    if (INDUSTRIES[tabId]) {
      this.activeIndustry.set(INDUSTRIES[tabId]);
    } else {
      this.activeIndustry.set(undefined);
    }
  }
}
