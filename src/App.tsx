import React, { useState } from 'react';
import { 
  BookOpen, BrainCircuit, FileText, CheckCircle2, 
  XCircle, AlertCircle, Loader2, ArrowRight, RefreshCw, PenTool, Upload
} from 'lucide-react';
import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export default function App() {
  // State: 'SETUP' -> 'GENERATING' -> 'TESTING' -> 'EVALUATING' -> 'RESULTS'
  const [appState, setAppState] = useState('SETUP');
  const [errorMsg, setErrorMsg] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  // Konfigurasi Pengguna
  const [referenceText, setReferenceText] = useState('');
  const [config, setConfig] = useState({ mcq: 3, cloze: 2, essay: 1 });

  // Data Soal & Jawaban
  const [testData, setTestData] = useState<any>(null);
  const [userAnswers, setUserAnswers] = useState<any>({ mcq: {}, cloze: {}, essay: {} });
  const [results, setResults] = useState<any>({ score: 0, mcq: {}, cloze: {}, essayFeedback: [] });

  // --------------------------------------------------------------------------
  // FUNGSI 0: UPLOAD FILE
  // --------------------------------------------------------------------------
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setErrorMsg('');

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('/api/extract-text', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Gagal mengekstrak teks dari file.');
      }

      const data = await response.json();
      if (!data.text || data.text.trim() === '') {
        throw new Error('Teks tidak ditemukan dalam dokumen tersebut.');
      }
      setReferenceText(data.text);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Terjadi kesalahan saat mengunggah file.');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  // --------------------------------------------------------------------------
  // FUNGSI 1: GENERATE SOAL (Memanggil AI)
  // --------------------------------------------------------------------------
  const generateQuestions = async () => {
    if (referenceText.trim().length < 50) {
      setErrorMsg("Teks referensi terlalu pendek. Masukkan landasan teori atau abstrak yang komprehensif.");
      return;
    }
    setErrorMsg('');
    setAppState('GENERATING');

    const systemPrompt = "Anda adalah seorang Profesor Ilmu Linguistik dan Ahli Desain Instruksional. Buat instrumen tes berkualitas tinggi berdasarkan teks referensi yang diberikan. Output WAJIB mengikuti skema JSON yang diberikan.";
    const userQuery = `
      REFERENSI:
      """${referenceText}"""
      
      Instruksi:
      1. Buat ${config.mcq} soal Pilihan Ganda (MCQ). Distraktor harus berupa miskonsepsi logis, bukan jawaban yang asal salah.
      2. Buat ${config.cloze} soal Kalimat Rumpang (Cloze). Hilangkan kata kunci konseptual.
      3. Buat ${config.essay} soal Esai. Tuntut analisis atau sintesis dari teks. Sertakan rubrik/poin ekspektasi.
    `;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: userQuery,
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mcq: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctAnswerIndex: { type: Type.INTEGER, description: "Indeks (0-3) jawaban benar" },
                    explanation: { type: Type.STRING, description: "Pembahasan mendalam mengapa jawaban ini benar" }
                  },
                  required: ["question", "options", "correctAnswerIndex", "explanation"]
                }
              },
              cloze: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    textBefore: { type: Type.STRING, description: "Teks sebelum rumpang" },
                    answer: { type: Type.STRING, description: "Kata konseptual yang dihilangkan" },
                    textAfter: { type: Type.STRING, description: "Teks setelah rumpang" },
                    explanation: { type: Type.STRING }
                  },
                  required: ["textBefore", "answer", "textAfter", "explanation"]
                }
              },
              essay: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    expectedPoints: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Rubrik ekspektasi jawaban" }
                  },
                  required: ["question", "expectedPoints"]
                }
              }
            },
            required: ["mcq", "cloze", "essay"]
          }
        }
      });

      if (!response.text) {
         throw new Error("Invalid response from AI");
      }

      const parsedData = JSON.parse(response.text);
      
      setTestData(parsedData);
      setUserAnswers({ mcq: {}, cloze: {}, essay: {} });
      setAppState('TESTING');

    } catch (err: any) {
      console.error(err);
      setErrorMsg(`Terjadi kesalahan (${err.message}). Silakan coba lagi.`);
      setAppState('SETUP');
    }
  };

  // --------------------------------------------------------------------------
  // FUNGSI 2: EVALUASI JAWABAN (Grading MCQ/Cloze lokal + Esai via AI)
  // --------------------------------------------------------------------------
  const submitTest = async () => {
    setAppState('EVALUATING');
    let totalScore = 0; let maxScore = 0;
    const evalResults: any = { mcq: {}, cloze: {}, essayFeedback: [] };

    // 1. Auto-Grade MCQ
    (testData.mcq || []).forEach((q: any, idx: number) => {
      maxScore += 1;
      const userAns = userAnswers.mcq[idx];
      const isCorrect = userAns === q.correctAnswerIndex;
      if (isCorrect) totalScore += 1;
      evalResults.mcq[idx] = { isCorrect, userAns };
    });

    // 2. Auto-Grade Cloze (Case insensitive & longgar)
    (testData.cloze || []).forEach((q: any, idx: number) => {
      maxScore += 1;
      const userAns = (userAnswers.cloze[idx] || '').trim().toLowerCase();
      const correctAns = q.answer.trim().toLowerCase();
      const isCorrect = userAns === correctAns || (userAns.length > 2 && correctAns.includes(userAns));
      if (isCorrect) totalScore += 1;
      evalResults.cloze[idx] = { isCorrect, userAns };
    });

    // 3. AI-Grade Essay
    if (testData.essay && testData.essay.length > 0) {
      try {
        const systemPrompt = "Anda adalah Asisten Penilai Akademik. Evaluasi jawaban peserta untuk soal esai berdasarkan teks referensi. Berikan nilai (0-10) dan kritik konstruktif untuk setiap jawaban.";
        const userQuery = `
          REFERENSI ASLI: "${referenceText}"
          
          JAWABAN PESERTA:
          ${testData.essay.map((q: any, idx: number) => `
            Soal: ${q.question}
            Rubrik Kunci: ${q.expectedPoints.join('; ')}
            Jawaban: "${userAnswers.essay[idx] || '[Kosong]'}"
          `).join('\n')}
        `;

        const response = await ai.models.generateContent({
          model: 'gemini-3.1-pro-preview',
          contents: userQuery,
          config: {
            systemInstruction: systemPrompt,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                evaluations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      scoreOutOf10: { type: Type.INTEGER },
                      feedback: { type: Type.STRING, description: "Kritik akademis mengenai kelengkapan dan kedalaman analisis." }
                    },
                    required: ["scoreOutOf10", "feedback"]
                  }
                }
              },
              required: ["evaluations"]
            }
          }
        });

        if (!response.text) {
           throw new Error("Invalid response from AI");
        }

        const parsedData = JSON.parse(response.text);
        const parsedEssayEval = parsedData.evaluations || [];
        
        evalResults.essayFeedback = parsedEssayEval;
        
        parsedEssayEval.forEach((evalData: any) => {
           maxScore += 3; // Esai berbobot 3x MCQ
           totalScore += ((evalData.scoreOutOf10 || 0) / 10) * 3;
        });

      } catch (err) {
        console.error(err);
        evalResults.essayFeedback = testData.essay.map(() => ({ scoreOutOf10: 0, feedback: "Gagal memproses evaluasi AI. Reviu secara mandiri." }));
      }
    }

    setResults({ score: maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0, ...evalResults });
    setAppState('RESULTS');
  };

  // ============================================================================
  // RENDER UI
  // ============================================================================
  
  // TAMPILAN 1: SETUP
  if (appState === 'SETUP') {
    return (
      <div className="min-h-screen bg-slate-50 p-6 font-sans text-slate-800">
        <div className="max-w-4xl mx-auto space-y-6">
          <header className="mb-8">
            <h1 className="text-3xl font-bold text-indigo-900 flex items-center gap-3">
              <BrainCircuit className="w-8 h-8 text-indigo-600" />
              Kognitika
            </h1>
            <p className="text-slate-600 mt-2">AI Assessment Engine untuk Analisis Akademik & Evaluasi Kognitif.</p>
          </header>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-500"/> Masukkan Teks Referensi
              </h2>
              <div className="relative">
                <input 
                  type="file" 
                  id="file-upload" 
                  className="hidden" 
                  accept=".pdf,.docx,.doc,.pptx,.ppt,.txt"
                  onChange={handleFileUpload}
                  disabled={isUploading}
                />
                <label 
                  htmlFor="file-upload" 
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer
                    ${isUploading ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed' : 'bg-white text-indigo-600 border-indigo-200 hover:bg-indigo-50'}
                  `}
                >
                  {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {isUploading ? 'Mengekstrak...' : 'Unggah Dokumen'}
                </label>
              </div>
            </div>
            <textarea
              className="w-full h-64 p-4 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none resize-y"
              placeholder="Masukkan abstrak jurnal, materi, landasan teori, atau unggah dokumen (PDF, DOCX, PPTX)..."
              value={referenceText}
              onChange={(e) => setReferenceText(e.target.value)}
              disabled={isUploading}
            />

            <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <label className="block text-sm font-medium text-slate-700 mb-2">Jumlah Pilihan Ganda</label>
                <input type="number" min="0" max="10" className="w-full p-2 border border-slate-300 rounded-lg outline-none" 
                  value={config.mcq} onChange={e => setConfig({...config, mcq: parseInt(e.target.value) || 0})} />
              </div>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <label className="block text-sm font-medium text-slate-700 mb-2">Jumlah Kalimat Rumpang</label>
                <input type="number" min="0" max="10" className="w-full p-2 border border-slate-300 rounded-lg outline-none" 
                  value={config.cloze} onChange={e => setConfig({...config, cloze: parseInt(e.target.value) || 0})} />
              </div>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <label className="block text-sm font-medium text-slate-700 mb-2">Jumlah Esai Analitis</label>
                <input type="number" min="0" max="5" className="w-full p-2 border border-slate-300 rounded-lg outline-none" 
                  value={config.essay} onChange={e => setConfig({...config, essay: parseInt(e.target.value) || 0})} />
              </div>
            </div>

            {errorMsg && (
              <div className="mt-4 p-4 bg-red-50 text-red-700 rounded-xl flex items-center gap-3">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <p className="text-sm font-medium">{errorMsg}</p>
              </div>
            )}

            <button 
              onClick={generateQuestions}
              className="mt-8 w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-4 px-6 rounded-xl transition-all flex items-center justify-center gap-2"
            >
              <BrainCircuit className="w-5 h-5" /> Generate Instrumen Ujian
            </button>
          </div>
        </div>
      </div>
    );
  }

  // TAMPILAN 2: LOADING (GENERATING / EVALUATING)
  if (appState === 'GENERATING' || appState === 'EVALUATING') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center font-sans">
        <Loader2 className="w-12 h-12 text-indigo-600 animate-spin mb-6" />
        <h2 className="text-2xl font-semibold text-slate-800">
          {appState === 'GENERATING' ? 'AI Sedang Membedah Referensi...' : 'AI Sedang Mengevaluasi Jawaban Anda...'}
        </h2>
      </div>
    );
  }

  // TAMPILAN 3: TESTING (Pengerjaan Ujian)
  if (appState === 'TESTING' && testData) {
    return (
      <div className="min-h-screen bg-slate-50 p-6 font-sans pb-24">
        <div className="max-w-4xl mx-auto space-y-8">
          <header className="flex justify-between items-center bg-white p-4 rounded-2xl shadow-sm border border-slate-200 sticky top-4 z-10">
            <h1 className="text-xl font-bold text-indigo-900 flex items-center gap-2">
              <PenTool className="w-5 h-5" /> Sesi Evaluasi Kognitif
            </h1>
            <button onClick={submitTest} className="bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded-lg font-medium shadow-sm transition-colors flex items-center gap-2">
              Kumpulkan <ArrowRight className="w-4 h-4" />
            </button>
          </header>

          {/* Soal MCQ */}
          {testData.mcq?.length > 0 && (
            <section>
              <h3 className="text-lg font-bold text-slate-700 mb-4">A. Pilihan Ganda</h3>
              <div className="space-y-6">
                {testData.mcq.map((q: any, idx: number) => (
                  <div key={idx} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                    <p className="font-medium text-slate-800 mb-4">{idx + 1}. {q.question}</p>
                    <div className="space-y-3">
                      {q.options.map((opt: string, optIdx: number) => (
                        <label key={optIdx} className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer ${userAnswers.mcq[idx] === optIdx ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600' : 'border-slate-200 hover:bg-slate-50'}`}>
                          <input type="radio" name={`mcq-${idx}`} className="mt-1" checked={userAnswers.mcq[idx] === optIdx} onChange={() => setUserAnswers({...userAnswers, mcq: {...userAnswers.mcq, [idx]: optIdx}})} />
                          <span className="text-slate-700">{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Soal Cloze */}
          {testData.cloze?.length > 0 && (
            <section>
              <h3 className="text-lg font-bold text-slate-700 mb-4">B. Kalimat Rumpang</h3>
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-6">
                {testData.cloze.map((q: any, idx: number) => (
                  <div key={idx} className="leading-relaxed text-slate-800 text-lg">
                    <span className="font-bold mr-2 text-indigo-400">{idx + 1}.</span>
                    <span>{q.textBefore}</span>
                    <input type="text" className="mx-2 px-3 py-1 w-48 border-b-2 border-slate-400 focus:border-indigo-600 outline-none bg-slate-50 text-center text-indigo-900" placeholder="..." value={userAnswers.cloze[idx] || ''} onChange={(e) => setUserAnswers({...userAnswers, cloze: {...userAnswers.cloze, [idx]: e.target.value}})} />
                    <span>{q.textAfter}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Soal Esai */}
          {testData.essay?.length > 0 && (
            <section>
              <h3 className="text-lg font-bold text-slate-700 mb-4">C. Esai Analitis</h3>
              <div className="space-y-6">
                {testData.essay.map((q: any, idx: number) => (
                  <div key={idx} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                    <p className="font-medium text-slate-800 mb-4">{idx + 1}. {q.question}</p>
                    <textarea className="w-full h-40 p-4 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none resize-y" placeholder="Tulis analisis Anda..." value={userAnswers.essay[idx] || ''} onChange={(e) => setUserAnswers({...userAnswers, essay: {...userAnswers.essay, [idx]: e.target.value}})} />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    );
  }

  // TAMPILAN 4: RESULTS
  if (appState === 'RESULTS') {
    return (
      <div className="min-h-screen bg-slate-50 p-6 font-sans pb-24">
        <div className="max-w-4xl mx-auto space-y-8">
          <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-200 text-center">
            <h1 className="text-2xl font-bold text-slate-800 mb-2">Laporan Evaluasi</h1>
            <div className="inline-flex items-center justify-center w-32 h-32 rounded-full border-8 border-indigo-100 mt-4 mb-4">
              <span className="text-4xl font-black text-indigo-600">{results.score}</span>
            </div>
            <br/>
            <button onClick={() => setAppState('SETUP')} className="mt-6 inline-flex items-center gap-2 text-indigo-600 hover:text-indigo-800 font-medium bg-indigo-50 px-4 py-2 rounded-lg">
              <RefreshCw className="w-4 h-4" /> Uji Referensi Baru
            </button>
          </div>

          {/* Evaluasi MCQ */}
          {testData.mcq?.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-xl font-bold text-slate-800">Evaluasi Pilihan Ganda</h3>
              {testData.mcq.map((q: any, idx: number) => {
                const res = results.mcq[idx];
                return (
                  <div key={idx} className={`p-6 rounded-2xl border ${res.isCorrect ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
                    <div className="flex gap-3">
                      {res.isCorrect ? <CheckCircle2 className="w-6 h-6 text-green-600 mt-1" /> : <XCircle className="w-6 h-6 text-red-600 mt-1" />}
                      <div className="flex-1">
                        <p className="font-semibold text-slate-800">{q.question}</p>
                        
                        <div className="mt-4 space-y-3">
                          {res.isCorrect ? (
                            <div className="p-3 bg-green-100 border border-green-300 rounded-xl text-green-900 text-sm font-medium flex items-start gap-2">
                              <span className="font-bold min-w-[20px]">{String.fromCharCode(65 + res.userAns)}.</span>
                              <span>{q.options[res.userAns]}</span>
                            </div>
                          ) : (
                            <>
                              <div className="p-3 bg-red-100 border border-red-300 rounded-xl text-red-900 text-sm flex items-start gap-2">
                                <span className="font-bold min-w-[100px]">Jawaban Anda:</span>
                                <span className="line-through opacity-80 flex-1">{res.userAns !== undefined ? `${String.fromCharCode(65 + res.userAns)}. ${q.options[res.userAns]}` : '[Tidak Dijawab]'}</span>
                              </div>
                              <div className="p-3 bg-green-100 border border-green-300 rounded-xl text-green-900 text-sm font-medium flex items-start gap-2">
                                <span className="font-bold min-w-[100px]">Kunci Jawaban:</span>
                                <span className="flex-1">{String.fromCharCode(65 + q.correctAnswerIndex)}. {q.options[q.correctAnswerIndex]}</span>
                              </div>
                            </>
                          )}
                        </div>
                        
                        <div className={`mt-5 pt-4 border-t ${res.isCorrect ? 'border-green-200' : 'border-red-200'}`}>
                          <p className="text-sm font-bold text-slate-800 mb-1">Pembahasan:</p>
                          <p className="text-sm text-slate-700 leading-relaxed">{q.explanation}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Evaluasi Cloze */}
          {testData.cloze?.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-xl font-bold text-slate-800">Evaluasi Kalimat Rumpang</h3>
              {testData.cloze.map((q: any, idx: number) => {
                const res = results.cloze[idx];
                return (
                  <div key={idx} className={`p-6 rounded-2xl border ${res.isCorrect ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
                    <p className="text-slate-800">
                      {q.textBefore} <strong className={res.isCorrect ? "text-green-700 underline" : "text-red-600 line-through"}>{res.userAns || '___'}</strong> {q.textAfter}
                    </p>
                    {!res.isCorrect && <p className="text-sm mt-2 text-green-700">Kunci: <strong>{q.answer}</strong></p>}
                    <p className="mt-4 pt-4 border-t border-slate-300 text-sm text-slate-700">{q.explanation}</p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Evaluasi Esai */}
          {testData.essay?.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-xl font-bold text-slate-800">Evaluasi Esai AI</h3>
              {testData.essay.map((q: any, idx: number) => {
                const feedback = results.essayFeedback[idx] || {};
                return (
                  <div key={idx} className="bg-indigo-50 border border-indigo-200 p-6 rounded-2xl">
                    <div className="flex justify-between items-start mb-4">
                      <h4 className="font-bold text-indigo-900 pr-4">{q.question}</h4>
                      <div className="bg-indigo-600 text-white font-bold px-3 py-1 rounded-lg shrink-0">{feedback.scoreOutOf10}/10</div>
                    </div>
                    <p className="text-sm text-slate-700 italic mb-4">Jawaban Anda: "{userAnswers.essay[idx] || '-'}"</p>
                    <p className="mt-4 pt-4 border-t border-indigo-200 text-sm text-slate-800"><strong>Feedback AI:</strong> {feedback.feedback}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
}
