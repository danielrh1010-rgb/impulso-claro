interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function isSpeechDictationSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function isAudioClipSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';
}

export function startLiveDictation(callbacks: {
  onTranscript: (text: string, isFinal: boolean) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): (() => void) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) {
    callbacks.onError('Tu navegador no soporta dictado directo; usa texto o grabación de audio con Gemini.');
    return null;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    callbacks.onError('El dictado por voz del navegador requiere conexión. Puedes escribir normalmente sin conexión.');
    return null;
  }

  try {
    const recognition = new Ctor();
    recognition.lang = 'es-MX';
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let fullText = '';
      for (let i = 0; i < event.results.length; i++) {
        fullText += event.results[i][0]?.transcript ?? '';
        fullText += ' ';
      }
      callbacks.onTranscript(fullText.trim(), true);
    };

    recognition.onerror = (event) => {
      const msg =
        event.error === 'not-allowed'
          ? 'Permiso de micrófono denegado. Actívalo en el navegador o escribe tu idea.'
          : event.error === 'no-speech'
            ? 'No se detectó voz. Intenta hablar más cerca del micrófono.'
            : `No se pudo completar el dictado (${event.error}).`;
      callbacks.onError(msg);
    };

    recognition.onend = () => callbacks.onEnd();
    recognition.start();

    return () => {
      try {
        recognition.stop();
      } catch {
        // Ignore already stopped
      }
    };
  } catch {
    callbacks.onError('No fue posible iniciar el micrófono.');
    return null;
  }
}

export async function startAudioClipCapture(): Promise<{
  stopAndEncode: () => Promise<{ data: string; mime_type: string }>;
  cancel: () => void;
}> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus'
    : 'audio/webm';
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };
  recorder.start();

  const cleanup = () => {
    stream.getTracks().forEach((t) => t.stop());
  };

  return {
    stopAndEncode: () =>
      new Promise((resolve, reject) => {
        recorder.onstop = () => {
          cleanup();
          const blob = new Blob(chunks, { type: mimeType.split(';')[0] });
          const reader = new FileReader();
          reader.onloadend = () => {
            const result = String(reader.result || '');
            const base64 = result.includes(',') ? result.split(',')[1] : result;
            resolve({ data: base64, mime_type: blob.type || 'audio/webm' });
          };
          reader.onerror = () => reject(new Error('No se pudo leer el audio grabado.'));
          reader.readAsDataURL(blob);
        };
        recorder.stop();
      }),
    cancel: () => {
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // Ignore
      }
      cleanup();
    }
  };
}
