type NdefRecord = {
  recordType: string;
  data?: DataView;
  encoding?: string;
};

type NdefReadingEvent = {
  message: { records: NdefRecord[] };
};

type NdefReaderInstance = {
  scan: (options?: { signal?: AbortSignal }) => Promise<void>;
  onreading: ((event: NdefReadingEvent) => void) | null;
  onreadingerror: (() => void) | null;
};

export function webNfcSupported(): boolean {
  return typeof window !== "undefined" && "NDEFReader" in window;
}

function recordText(record: NdefRecord): string {
  if (!record.data || record.data.byteLength === 0) return "";
  const bytes = new Uint8Array(record.data.buffer, record.data.byteOffset, record.data.byteLength);
  const encoding = record.encoding || "utf-8";
  try {
    const direct = new TextDecoder(encoding).decode(bytes).replace(/\0/g, "").trim();
    if (record.recordType !== "text") return direct;
    const status = bytes[0] ?? 0;
    const langLen = status & 0x3f;
    if (langLen < bytes.length - 1) {
      const utf16 = (status & 0x80) !== 0;
      const sliced = new TextDecoder(utf16 ? "utf-16" : "utf-8").decode(bytes.subarray(1 + langLen)).trim();
      if (sliced) return sliced;
    }
    return direct;
  } catch {
    return "";
  }
}

export function readNfcTag(signal: AbortSignal): Promise<string> {
  const Reader = (window as unknown as { NDEFReader?: new () => NdefReaderInstance }).NDEFReader;
  if (!Reader) return Promise.reject(new Error("unsupported"));
  const reader = new Reader();
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error("nfc"));
    signal.addEventListener("abort", fail, { once: true });
    reader.onreadingerror = fail;
    reader.onreading = (event) => {
      const text = event.message.records.map(recordText).filter(Boolean).join(" ");
      resolve(text);
    };
    reader.scan({ signal }).catch(reject);
  });
}
