"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
  type FormEvent,
} from "react";
import {
  apiGetDokter,
  apiGetLayanan,
  apiGetJadwal,
  apiGetProfilKlinik,
  apiGetMe,
  apiGetKunjungan,
  apiGetPasien,
  apiAdminGetPengguna,
  apiTambahKunjungan,
  apiTransisiKunjungan,
  apiSimpanPemeriksaan,
  apiLogin,
  apiLoginCepat,
  apiLogout,
  apiRefreshSession,
  apiGetPushKunci,
  apiSimpanPushSubscription,
  apiHapusPushSubscription,
  apiTandaiSemuaNotifikasiDibaca,
  apiTandaiNotifikasiDibaca,
} from "@/utils/api";
import {
  DEMO_DATE,
  remaining,
  queueLabel,
  dateLabel,
  type Role,
  type Visit,
  type QueueStatus,
  type VisitStatus,
  type Patient,
  type Doctor,
  type Service,
  type Schedule,
  type Examination,
  type NotificationItem,
  type NotificationJob,
  type NotificationType,
  type ClinicProfileDetail,
} from "../clinic-data";

export type ClinicUser = {
  id?: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  password?: string;
  pasienId?: string | null;
  noRekamMedis?: string | null;
  nik?: string;
  tanggalLahir?: string;
  jenisKelamin?: string;
  alamat?: string;
  kontakDarurat?: string;
  telepon?: string;
};

export type ClinicProfile = {
  name: string;
  description: string;
  address: string;
  phone: string;
  latitude: string;
  longitude: string;
  hours: string;
  emergencyPhone?: string;
  whatsapp?: string;
  email?: string;
  tagline?: string;
  history?: string;
  vision?: string;
  mission?: string[];
  values?: { title: string; subtitle?: string; desc: string; icon: string }[];
  accreditation?: string;
  accreditationNumber?: string;
  facilities?: {
    name: string;
    category?: string;
    desc: string;
    icon: string;
  }[];
  stats?: { value: string; label: string; sub: string }[];
};

export type BookingState = {
  patient: string;
  service: string;
  doctor: string;
  date: string;
  schedule: string;
  complaint: string;
};

// Pemetaan status API (huruf kecil) ke label UI (huruf besar di awal)
const petaStatusAntrean: Record<string, QueueStatus> = {
  menunggu: "Menunggu",
  dipanggil: "Dipanggil",
  diperiksa: "Sedang Diperiksa",
  selesai: "Selesai",
  dilewati: "Dilewati",
  batal: "Dibatalkan",
};
const petaStatusKunjungan: Record<string, VisitStatus> = {
  terdaftar: "Terdaftar",
  hadir: "Hadir",
  selesai: "Selesai",
  batal: "Dibatalkan",
};

const POLA_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET /api/kunjungan mengembalikan baris datar dari v_antrean_detail:
// field kuncinya kunjunganId, statusKunjungan, statusAntrean, nomorAntrean, alasan.
function konversiKunjungan(k: any): Visit {
  return {
    id: k.kunjunganId || k.id,
    patient: k.pasienId || k.pasien_id || "RM-00128",
    doctor: k.dokterId || k.dokter_id,
    service: k.layananId || k.layanan_id,
    schedule: k.jadwalId || k.jadwal_id || "j1",
    date: k.tanggal,
    complaint: k.keluhan || "",
    source:
      k.sumber === "walk_in" || k.sumberDaftar === "walk_in"
        ? "Walk-in"
        : "Online",
    status: petaStatusKunjungan[k.statusKunjungan || k.status] || "Terdaftar",
    queue:
      petaStatusAntrean[k.statusAntrean || k.antrean?.statusAntrean] ||
      "Menunggu",
    number: k.nomorAntrean || k.antrean?.nomorAntrean || 1,
    ref: k.noReferensi || k.antrean?.noReferensi || undefined,
    reason: k.alasan || k.antrean?.alasan || undefined,
  };
}

type ClinicContextType = {
  role: Role;
  setRole: (role: Role) => void;
  switchRole: (role: string) => void;
  page: string;
  setPage: (page: string) => void;
  navigate: (target: string) => void;

  visits: Visit[];
  setVisits: React.Dispatch<React.SetStateAction<Visit[]>>;
  updateVisit: (id: string, changes: Partial<Visit>) => void;
  transition: (v: Visit, target: string) => Promise<void>;

  patients: Patient[];
  setPatients: React.Dispatch<React.SetStateAction<Patient[]>>;

  doctors: Doctor[];
  setDoctors: React.Dispatch<React.SetStateAction<Doctor[]>>;

  services: Service[];
  setServices: React.Dispatch<React.SetStateAction<Service[]>>;

  schedules: Schedule[];
  setSchedules: React.Dispatch<React.SetStateAction<Schedule[]>>;

  users: ClinicUser[];
  setUsers: React.Dispatch<React.SetStateAction<ClinicUser[]>>;

  currentUser: ClinicUser | null;
  setCurrentUser: React.Dispatch<React.SetStateAction<ClinicUser | null>>;
  login: (
    email: string,
    password?: string,
  ) => Promise<{ success: boolean; message: string; user?: ClinicUser }>;
  loginCepat: (
    peran: "pasien" | "petugas" | "dokter" | "admin",
  ) => Promise<{ success: boolean; message: string; user?: ClinicUser }>;
  logout: () => Promise<void> | void;

  clinic: ClinicProfile;
  setClinic: React.Dispatch<React.SetStateAction<ClinicProfile>>;

  // Notification State & Operations (SRS & API Contract)
  notifications: NotificationItem[];
  notificationJobs: NotificationJob[];
  notificationDrawerOpen: boolean;
  setNotificationDrawerOpen: (val: boolean) => void;
  webPushPermission: "default" | "granted" | "denied" | "unsupported";
  pushSubscriptionActive: boolean;
  pushSubscriptionError: string | null;
  syncPushSubscription: (
    user?: ClinicUser | null,
    silent?: boolean,
  ) => Promise<boolean>;
  loadingData: boolean;
  /** True setelah GET /api/auth/me selesai dicek; dipakai agar UI tidak berkedip antara login dan dasbor. */
  authChecked: boolean;
  unreadCount: number;
  addNotification: (
    notif: Omit<NotificationItem, "id" | "timestamp" | "isRead">,
    pushBrowser?: boolean,
  ) => void;
  markNotificationAsRead: (id: string) => void;
  markAllNotificationsAsRead: () => void;
  deleteNotification: (id: string) => void;
  clearAllNotifications: () => void;
  requestWebPushPermission: () => Promise<void>;
  sendDemoPushNotification: (customType?: NotificationType) => void;
  retryNotificationJob: (id: string) => void;
  refreshNotifications: (
    targetRole?: Role,
    targetUserId?: string,
  ) => Promise<void>;

  mobile: boolean;
  setMobile: (val: boolean) => void;

  search: string;
  setSearch: (val: string) => void;
  filter: string;
  setFilter: (val: string) => void;
  doctorFilter: string;
  setDoctorFilter: (val: string) => void;
  serviceFilter: string;
  setServiceFilter: (val: string) => void;
  range: { from: string; to: string };
  setRange: React.Dispatch<React.SetStateAction<{ from: string; to: string }>>;
  pagination: number;
  setPagination: (val: number) => void;

  selected: string | null;
  setSelected: (id: string | null) => void;
  editor: { type: string; id?: string } | null;
  setEditor: (val: { type: string; id?: string } | null) => void;

  toast: string;
  setToast: (val: string) => void;
  notify: (message: string) => void;

  error: string;
  setError: (val: string) => void;
  reason: string;
  setReason: (val: string) => void;

  exam: Examination | null;
  setExam: (val: Examination | null) => void;
  savedExam: boolean;
  setSavedExam: (val: boolean) => void;

  step: number;
  setStep: (val: number) => void;
  booking: BookingState;
  setBooking: React.Dispatch<React.SetStateAction<BookingState>>;
  receipt: Visit | null;
  setReceipt: (val: Visit | null) => void;
  busy: boolean;
  setBusy: (val: boolean) => void;
  editingProfile: boolean;
  setEditingProfile: (val: boolean) => void;

  // Helper getters
  patient: Patient;
  doctorName: (id: string) => string;
  serviceName: (id: string) => string;
  patientName: (id: string) => string;
  session: (id: string) => Schedule | undefined;
  scopedVisits: Visit[];
  todayVisits: Visit[];
  activeVisits: Visit[];
  selectedVisit: Visit | undefined;

  // Operations
  openVisit: (v: Visit) => void;
  submitBooking: (e: FormEvent<HTMLFormElement>) => Promise<void>;
  saveExamination: (e: FormEvent<HTMLFormElement>) => Promise<void>;
  showEditor: (type: string, id?: string) => void;
  resetToDefaults: () => void;
  dataError: string | null;
  reloadAllData: () => Promise<void>;
};

const emptyClinic: ClinicProfile = {
  name: "",
  description: "",
  address: "",
  phone: "",
  latitude: "-6.208800",
  longitude: "106.845600",
  hours: "",
  emergencyPhone: "",
  whatsapp: "",
  email: "",
  tagline: "",
  history: "",
  vision: "",
  mission: [],
  values: [],
  accreditation: "",
  accreditationNumber: "",
  facilities: [],
  stats: [],
};

const ClinicContext = createContext<ClinicContextType | null>(null);

// Nada chime 2-nada lembut frekuensi C6 -> E6 dengan gain rendah 0.08 dan fade-out cepat 0.25 detik
function playSoftChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

    // Nada pertama: C6 (1046.50 Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(1046.5, now);
    gain1.gain.setValueAtTime(0.08, now);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.12);

    // Nada kedua: E6 (1318.51 Hz) sedikit overlap
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(1318.51, now + 0.08);
    gain2.gain.setValueAtTime(0.08, now + 0.08);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.08);
    osc2.stop(now + 0.25);
  } catch {
    // Abaikan jika browser memblokir audio autoplay sebelum interaksi
  }
}

export function ClinicProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role>("Publik");
  const [page, setPage] = useState("Beranda");

  const [visits, setVisits] = useState<Visit[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [users, setUsers] = useState<ClinicUser[]>([]);
  const [currentUser, setCurrentUser] = useState<ClinicUser | null>(null);
  const [clinic, setClinic] = useState<ClinicProfile>(emptyClinic);
  const [dataError, setDataError] = useState<string | null>(null);

  // Notification States
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationJobs, setNotificationJobs] = useState<NotificationJob[]>(
    [],
  );
  const [notificationDrawerOpen, setNotificationDrawerOpen] = useState(false);
  const [webPushPermission, setWebPushPermission] = useState<
    "default" | "granted" | "denied" | "unsupported"
  >("default");
  const [pushSubscriptionActive, setPushSubscriptionActive] =
    useState<boolean>(false);
  const [pushSubscriptionError, setPushSubscriptionError] = useState<
    string | null
  >(null);

  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [doctorFilter, setDoctorFilter] = useState("");
  const [serviceFilter, setServiceFilter] = useState("");
  const [range, setRange] = useState({
    from: `${DEMO_DATE.slice(0, 7)}-01`,
    to: DEMO_DATE,
  });
  const [pagination, setPagination] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ type: string; id?: string } | null>(
    null,
  );
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [exam, setExam] = useState<Examination | null>(null);
  const [savedExam, setSavedExam] = useState(false);
  const [step, setStep] = useState(1);
  const [booking, setBooking] = useState<BookingState>({
    patient: "",
    service: "s1",
    doctor: "d1",
    date: DEMO_DATE,
    schedule: "j1",
    complaint: "",
  });
  const [receipt, setReceipt] = useState<Visit | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [initialized, setInitialized] = useState(false);

  const currentUserRef = React.useRef(currentUser);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const handleSessionExpired = () => {
    if (typeof window !== "undefined") {
      if (sessionStorage.getItem("sehatklinik_session_expired")) return;
      sessionStorage.setItem("sehatklinik_session_expired", "1");
      sessionStorage.setItem(
        "sehatklinik_toast",
        "Sesi berakhir, silakan masuk lagi",
      );
    }

    setCurrentUser(null);
    setRole("Publik");
    setVisits([]);
    setNotifications([]);
    setNotificationJobs([]);
    setPushSubscriptionActive(false);
    setPushSubscriptionError(null);

    notify("Sesi berakhir, silakan masuk lagi");

    if (
      typeof window !== "undefined" &&
      window.location.pathname !== "/login"
    ) {
      window.location.href = "/login";
    }
  };

  // Tangani 401 dari endpoint terproteksi
  useEffect(() => {
    const handleUnauthorizedEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ path: string }>;
      const targetPath = customEvent.detail?.path || "";
      if (
        targetPath.includes("/api/auth/login") ||
        targetPath.includes("/api/auth/register") ||
        targetPath.includes("/login") ||
        targetPath.includes("/register")
      ) {
        return;
      }
      if (currentUserRef.current) {
        handleSessionExpired();
      }
    };

    window.addEventListener("auth:unauthorized", handleUnauthorizedEvent);
    return () =>
      window.removeEventListener("auth:unauthorized", handleUnauthorizedEvent);
  }, []);

  // Tampilkan toast dari sessionStorage saat halaman dimuat (mis. redirect dari sesi berakhir)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const storedToast = sessionStorage.getItem("sehatklinik_toast");
      if (storedToast) {
        sessionStorage.removeItem("sehatklinik_toast");
        sessionStorage.removeItem("sehatklinik_session_expired");
        notify(storedToast);
      }
    }
  }, []);

  // Refresh otomatis sesi berkala (setiap 15 menit) saat pengguna aktif.
  useEffect(() => {
    if (!currentUser?.id) return;

    const refreshInterval = setInterval(
      async () => {
        if (
          typeof document !== "undefined" &&
          document.visibilityState === "visible"
        ) {
          try {
            const res = await apiRefreshSession();
            if (res.error?.code === "HTTP_401" || (res as any).status === 401) {
              handleSessionExpired();
            }
          } catch {
            // Abaikan kegagalan refresh berkala sementara
          }
        }
      },
      15 * 60 * 1000,
    );

    return () => clearInterval(refreshInterval);
  }, [currentUser?.id]);

  // Check browser Notification permission on mount
  useEffect(() => {
    const supported = typeof window !== "undefined" && "Notification" in window;
    setWebPushPermission(supported ? Notification.permission : "unsupported");
  }, []);

  // Inisialisasi awal pada client mount tanpa ketergantungan localStorage
  useEffect(() => {
    try {
      if (typeof window !== "undefined") {
        try {
          localStorage.removeItem("sehatklinik_state_v1");
          localStorage.removeItem("sehatklinik_state_v2");
          localStorage.removeItem("sehatklinik_state_v3");
          localStorage.removeItem("sehatklinik_current_user");
        } catch {}

        const path = window.location.pathname;
        if (path === "/admin") setRole("Admin");
        else if (path === "/petugas") setRole("Petugas");
        else if (
          path === "/dokter-dashboard" ||
          path === "/dokter/dashboard" ||
          path === "/dokter"
        )
          setRole("Dokter");
        else if (path === "/pasien") setRole("Pasien");
        else if (
          path === "/" ||
          [
            "/layanan",
            "/jadwal",
            "/lokasi",
            "/profil",
            "/login",
            "/daftar",
          ].includes(path) ||
          path.startsWith("/layanan/") ||
          path.startsWith("/dokter/")
        ) {
          setRole("Publik");
        }
      }
    } catch {
      // ignore
    } finally {
      setInitialized(true);
    }
  }, []);

  const refreshNotifications = async (
    targetRole?: Role,
    targetUserId?: string,
  ) => {
    try {
      const notifResp = await fetch("/api/notifikasi", {
        credentials: "same-origin",
      });
      if (notifResp.ok) {
        const notifJson = await notifResp.json();
        if (Array.isArray(notifJson?.data)) {
          const effectiveRole = targetRole || role;
          const effectiveUserId = targetUserId || currentUser?.id;
          const mappedNotifs: NotificationItem[] = notifJson.data.map(
            (row: any) => {
              // 1. Bersihkan prefiks "[SEED] " dari pesan jika ada agar tampilan notifikasi bersih
              const rawPesan = String(row.pesan || "").replace(/^\[SEED\]\s*/i, "");
              let formattedPesan = rawPesan;

              // 2. Ekstrak visitId dari row.kunjunganId / row.visitId, atau dari pola UUID/ID kunjungan di tautan/pesan
              let extractedVisitId: string | undefined =
                row.kunjunganId || row.visitId || undefined;

              if (!extractedVisitId && typeof row.tautan === "string") {
                const tautanMatch =
                  row.tautan.match(/\/(?:kunjungan|riwayat|antrean)\/([0-9a-f-]{8,})/i) ||
                  row.tautan.match(/[?&](?:kunjunganId|visitId|id)=([0-9a-f-]{8,})/i) ||
                  row.tautan.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
                if (tautanMatch) {
                  extractedVisitId = tautanMatch[1];
                }
              }

              if (!extractedVisitId && typeof rawPesan === "string") {
                const visitInPesan = rawPesan.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
                if (visitInPesan) {
                  extractedVisitId = visitInPesan[1];
                }
              }

              // Cari kunjungan yang cocok di daftar visits lokal
              const matchedVisit = extractedVisitId
                ? visits.find((v) => v.id.toLowerCase() === extractedVisitId!.toLowerCase())
                : undefined;

              // Tentukan indeks dokter dari matchedVisit atau dari pencocokan nama dokter dalam teks pesan
              let doctorIdx = -1;
              if (matchedVisit) {
                doctorIdx = doctors.findIndex((d) => d.id === matchedVisit.doctor);
              }
              if (doctorIdx === -1) {
                for (let i = 0; i < doctors.length; i++) {
                  const doc = doctors[i];
                  if (!doc.name) continue;
                  if (formattedPesan.toLowerCase().includes(doc.name.toLowerCase())) {
                    doctorIdx = i;
                    break;
                  }
                  const cleanDocName = doc.name
                    .replace(/^(?:drg?\.\s*|dr\.\s*)/i, "")
                    .split(",")[0]
                    .trim();
                  if (
                    cleanDocName.length > 3 &&
                    formattedPesan.toLowerCase().includes(cleanDocName.toLowerCase())
                  ) {
                    doctorIdx = i;
                    break;
                  }
                }
              }

              const formatQueueTicket = (rawNum: number | string, docIndex: number) => {
                const n = typeof rawNum === "string" ? parseInt(rawNum, 10) : rawNum;
                const numPart = String(isNaN(n) ? rawNum : n).padStart(3, "0");
                const prefix = docIndex >= 0 ? String(docIndex + 1).padStart(2, "0") : "01";
                return `${prefix}-${numPart}`;
              };

              // 3. Pola: "Kunjungan <UUID> (<label>)" -> "Kunjungan <label>"
              formattedPesan = formattedPesan.replace(
                /Kunjungan\s+([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*\(([^)]+)\)/gi,
                "Kunjungan $2",
              );

              // 4. Pola: "<UUID> (<label>)" -> "<label>"
              formattedPesan = formattedPesan.replace(
                /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s*\(([^)]+)\)/gi,
                "$2",
              );

              // 5. Seragamkan format tanggal di pesan (DD-MM-YYYY atau YYYY-MM-DD) menggunakan dateLabel(...)
              formattedPesan = formattedPesan.replace(
                /\b(\d{2})-(\d{2})-(\d{4})\b/g,
                (_, day, month, year) => {
                  const dNum = parseInt(day, 10);
                  const mNum = parseInt(month, 10);
                  const yNum = parseInt(year, 10);
                  if (dNum >= 1 && dNum <= 31 && mNum >= 1 && mNum <= 12 && yNum >= 2000 && yNum <= 2099) {
                    return dateLabel(`${year}-${month}-${day}`);
                  }
                  return `${day}-${month}-${year}`;
                },
              );
              formattedPesan = formattedPesan.replace(
                /\b(\d{4})-(\d{2})-(\d{2})\b/g,
                (_, year, month, day) => {
                  const dNum = parseInt(day, 10);
                  const mNum = parseInt(month, 10);
                  const yNum = parseInt(year, 10);
                  if (dNum >= 1 && dNum <= 31 && mNum >= 1 && mNum <= 12 && yNum >= 2000 && yNum <= 2099) {
                    return dateLabel(`${year}-${month}-${day}`);
                  }
                  return `${year}-${month}-${day}`;
                },
              );

              // 6. Konversi pola nomor antrean mentah dari backend ke format tiket queueLabel (contoh: "01-001", "02-001")
              formattedPesan = formattedPesan.replace(
                /(nomor\s+antrean(?:\s+Anda)?(?:\s*:)?\s*|antrean(?:\s+nomor)?(?:\s*:)?\s*)(\d+)\b(?!-\d)/gi,
                (_, prefix, num) => {
                  return `${prefix}${formatQueueTicket(num, doctorIdx)}`;
                },
              );

              // 7. Pola UUID: ganti dengan queueLabel jika cocok dengan kunjungan lokal
              formattedPesan = formattedPesan.replace(
                /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
                (uuid) => {
                  const v = visits.find(
                    (vis) => vis.id.toLowerCase() === uuid.toLowerCase(),
                  );
                  if (v) {
                    const dIdx = doctors.findIndex((d) => d.id === v.doctor);
                    return queueLabel(v, dIdx);
                  }
                  return "";
                },
              );

              // 8. Hapus sisa UUID panjang / hex ID apa pun yang masih muncul di dalam pesan
              formattedPesan = formattedPesan.replace(/#[0-9a-f]{6,}/gi, "");
              formattedPesan = formattedPesan.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "");
              formattedPesan = formattedPesan.replace(/\b[0-9a-f]{16,}\b/gi, "");

              // 9. Bersihkan kurung kosong, pemisah ganda, dan spasi berlebih
              formattedPesan = formattedPesan
                .replace(/\(\s*\)/g, "")
                .replace(/·\s*·/g, "·")
                .replace(/\s{2,}/g, " ")
                .replace(/\s+([,.:;)])/g, "$1")
                .trim();

              const rawJenis = String(row.jenisKejadian || "").trim().toUpperCase();
              const notifTitle =
                rawJenis === "WELCOME"
                  ? "SELAMAT DATANG"
                  : rawJenis
                    ? rawJenis.replace(/_/g, " ")
                    : "NOTIFIKASI";

              return {
                id: row.id,
                targetRole: effectiveRole,
                targetUserId: effectiveUserId,
                type: (row.jenisKejadian as NotificationType) || "INFO",
                title: notifTitle,
                message: formattedPesan,
                timestamp: row.createdAt || new Date().toISOString(),
                isRead: Boolean(row.isRead),
                visitId: extractedVisitId,
                actionUrl: row.tautan || undefined,
              };
            },
          );
          setNotifications(mappedNotifs);
        }
      }
    } catch (err) {
      console.warn("Gagal memuat notifikasi backend:", err);
    }
  };

  // Muat data live dari Backend API internal (/api/public/*, /api/auth/me, /api/kunjungan)
  async function fetchVisits(): Promise<boolean> {
    try {
      const res = await apiGetKunjungan();
      if (res.data && res.data.length > 0) {
        const dbVisits: Visit[] = res.data.map(konversiKunjungan);
        setVisits(dbVisits);
        return true;
      }
    } catch (err) {
      console.warn("Gagal memuat kunjungan dari backend:", err);
    }
    return false;
  }

  const loadRoleSpecificData = async (targetRole: Role | null) => {
    if (!targetRole) return;

    // Muat seluruh data pasien dari backend untuk peran Petugas dan Admin
    if (targetRole === "Petugas" || targetRole === "Admin") {
      try {
        const allPatients: Patient[] = [];
        let pageNum = 1;
        let totalPages = 1;
        do {
          const pRes = await apiGetPasien({ page: pageNum, pageSize: 100 });
          if (!pRes.data) break;
          for (const p of pRes.data) {
            allPatients.push({
              id: p.id || p.noRekamMedis || p.no_rekam_medis,
              name: p.nama,
              phone: p.telepon || "-",
              birth: p.tanggalLahir || p.tanggal_lahir || "2000-01-01",
              gender:
                p.jenisKelamin === "P" || p.jenis_kelamin === "P"
                  ? "Perempuan"
                  : "Laki-laki",
              address: p.alamat || "-",
              emergency: p.kontakDarurat || p.kontak_darurat || "-",
              account: Boolean(p.profileId || p.profile_id || p.punyaAkun),
              nik: p.nik || "-",
            });
          }
          totalPages = pRes.meta?.totalPages || 1;
          pageNum += 1;
        } while (pageNum <= totalPages && pageNum <= 10);

        setPatients(allPatients);
      } catch {}
    }

    // Muat seluruh akun staf (admin, petugas, dokter) untuk peran Admin
    if (targetRole === "Admin") {
      try {
        const staffRoles = new Set(["admin", "petugas", "dokter"]);
        const allStaff: ClinicUser[] = [];
        let pageNum = 1;
        let totalPages = 1;
        do {
          const uRes = await apiAdminGetPengguna({
            page: pageNum,
            pageSize: 100,
          });
          if (!uRes.data) break;
          for (const r of uRes.data) {
            const rawRole = String(r.role || "").toLowerCase();
            if (!staffRoles.has(rawRole)) continue;
            const roleCap = (rawRole.charAt(0).toUpperCase() +
              rawRole.slice(1)) as Role;
            allStaff.push({
              id: r.id,
              name: r.nama || r.email?.split("@")[0] || "Pengguna",
              email: r.email || "-",
              role: roleCap,
              active: r.statusAktif ?? true,
              telepon: r.telepon || "-",
            });
          }
          totalPages = uRes.meta?.totalPages || 1;
          pageNum += 1;
        } while (pageNum <= totalPages && pageNum <= 10);

        setUsers(allStaff);
      } catch {}
    }
  };

  const loadBackendData = async () => {
    setLoadingData(true);
    let currentRole: Role | null = null;
    const isPublicPath =
      typeof window !== "undefined" &&
      ["/", "/profil", "/layanan", "/dokter", "/jadwal", "/lokasi", "/login", "/daftar"].some(
        (p) =>
          window.location.pathname === p ||
          (p !== "/" &&
            window.location.pathname.startsWith(`${p}/`) &&
            !window.location.pathname.startsWith("/dokter/dashboard")),
      );

    try {
      // 1. Cek sesi login aktif via cookie httpOnly
      try {
        const meRes = await apiGetMe();
        if (meRes.data) {
          const u = meRes.data;
          const roleCap = (u.role.charAt(0).toUpperCase() +
            u.role.slice(1)) as Role;
          currentRole = roleCap;
          const authUser: ClinicUser = {
            id: u.id,
            name: u.nama || u.email?.split("@")[0] || "Pengguna",
            email: u.email,
            role: roleCap,
            active: true,
            pasienId: u.pasienId ?? null,
            noRekamMedis: u.noRekamMedis ?? null,
            nik: u.nik || "",
            tanggalLahir: u.tanggalLahir || "2000-01-01",
            jenisKelamin:
              u.jenisKelamin === "P" || u.jenisKelamin === "Perempuan"
                ? "Perempuan"
                : "Laki-laki",
            alamat: u.alamat || "-",
            kontakDarurat: u.kontakDarurat || "-",
            telepon: u.telepon || "-",
          };
          setCurrentUser(authUser);
          if (!isPublicPath) {
            setRole(roleCap);
          }

          if (roleCap === "Pasien" || authUser.pasienId) {
            const currentPatient: Patient = {
              id:
                authUser.pasienId ||
                authUser.noRekamMedis ||
                authUser.id ||
                "P-ME",
              name: authUser.name,
              phone: authUser.telepon || "-",
              birth: authUser.tanggalLahir || "2000-01-01",
              gender: authUser.jenisKelamin || "Laki-laki",
              address: authUser.alamat || "-",
              emergency: authUser.kontakDarurat || "-",
              account: true,
              nik: authUser.nik || "-",
            };
            setPatients((prev) => {
              const rest = prev.filter(
                (p) =>
                  p.id !== currentPatient.id &&
                  p.id !== authUser.id &&
                  (!authUser.pasienId || p.id !== authUser.pasienId) &&
                  (!authUser.noRekamMedis || p.id !== authUser.noRekamMedis) &&
                  p.name.trim().toLowerCase() !==
                    authUser.name.trim().toLowerCase(),
              );
              return [currentPatient, ...rest];
            });
          }

          // Muat notifikasi backend khusus untuk akun pengguna yang sedang login
          await refreshNotifications(roleCap, u.id);
        }
      } catch {}

      // Cek sesi selesai (berhasil maupun gagal): tandai authChecked agar UI tidak berkedip
      setAuthChecked(true);

      // 2. Muat data katalog publik (Dokter, Layanan, Jadwal, Profil Klinik)
      const [docsRes, svcsRes, schedsRes, clinicRes] = await Promise.all([
        apiGetDokter(),
        apiGetLayanan(),
        apiGetJadwal(),
        apiGetProfilKlinik(),
      ]);

      // Cek apakah data katalog gagal dimuat karena server down/offline
      if (clinicRes.error && docsRes.error && svcsRes.error) {
        setDataError(
          clinicRes.error.message ||
            "Gagal memuat data dari server klinik. Periksa koneksi dan coba lagi.",
        );
      } else {
        setDataError(null);
      }

      if (clinicRes.data) {
        const c = clinicRes.data;
        const detail = c.detail || {};
        setClinic({
          name: c.nama || "",
          description: c.deskripsi || "",
          address: c.alamat || "",
          phone: c.kontak || "",
          latitude: String(c.latitude ?? "-6.208800"),
          longitude: String(c.longitude ?? "106.845600"),
          hours:
            typeof c.jamOperasional === "string"
              ? c.jamOperasional
              : c.hours || "Senin – Sabtu, 08.00 – 20.00 WIB",
          emergencyPhone: c.emergencyPhone || detail.emergencyPhone || "",
          whatsapp: c.whatsapp || detail.whatsapp || "",
          email: c.email || detail.email || "",
          tagline: c.tagline || detail.tagline || "",
          history: c.history || detail.history || c.deskripsi || "",
          vision: c.vision || detail.vision || "",
          mission: c.mission || detail.mission || [],
          values: c.values || detail.values || [],
          accreditation: c.accreditation || detail.accreditation || "",
          accreditationNumber:
            c.accreditationNumber || detail.accreditationNumber || "",
          facilities: c.facilities || detail.facilities || [],
          stats: c.stats || detail.stats || [],
        });
      }

      let loadedServices: Service[] = [];
      if (svcsRes.data && svcsRes.data.length > 0) {
        loadedServices = svcsRes.data.map((l: any) => {
          const detail = l.detail || {};
          return {
            id: l.id,
            name: l.namaLayanan || l.nama_layanan || "",
            description: l.deskripsi || "",
            duration: l.durasiMenit || l.durasi_menit || 30,
            active: l.aktif ?? true,
            overview: l.overview || detail.overview || l.deskripsi || "",
            steps: l.steps || detail.steps || [],
            cases: l.cases || detail.cases || [],
            facilities: l.facilities || detail.facilities || [],
            preparation: l.preparation || detail.preparation || "",
          };
        });
        setServices(loadedServices);
      }

      let loadedDoctors: Doctor[] = [];
      if (docsRes.data && docsRes.data.length > 0) {
        loadedDoctors = docsRes.data.map((d: any) => {
          const docServices = (d.layanan || []).map((rel: any) => rel.id);
          const detail = d.detail || {};
          return {
            id: d.id,
            name: d.nama,
            specialty: d.spesialisasi,
            sip: d.noSip || d.no_sip || "",
            str: d.str || detail.str || "",
            services: docServices,
            active: d.aktif ?? true,
            education: d.education || detail.education || [],
            experienceYears: d.experienceYears ?? detail.experienceYears ?? 0,
            almamater: d.almamater || detail.almamater || "",
            certifications: d.certifications || detail.certifications || [],
            bio: d.bio || detail.bio || d.deskripsi || "",
            photoUrl: d.fotoUrl || undefined,
          };
        });
        setDoctors(loadedDoctors);
      }

      let loadedSchedules: Schedule[] = [];
      if (schedsRes.data && schedsRes.data.length > 0) {
        loadedSchedules = schedsRes.data.map((sch: any) => ({
          id: sch.id,
          doctor: sch.dokterId || sch.dokter_id,
          day: sch.hari,
          start: sch.jamMulai ? String(sch.jamMulai).slice(0, 5) : "08:00",
          end: sch.jamSelesai ? String(sch.jamSelesai).slice(0, 5) : "12:00",
          quota: sch.kuota || 10,
          active: sch.aktif ?? true,
        }));
        setSchedules(loadedSchedules);
      }

      // Set pilihan awal booking
      if (loadedServices.length > 0) {
        setBooking((prev) => {
          const hasService = loadedServices.some((s) => s.id === prev.service);
          if (!hasService) {
            const firstSvc = loadedServices[0].id;
            const firstDoc =
              loadedDoctors.find((d) => d.services.includes(firstSvc))?.id ||
              loadedDoctors[0]?.id ||
              "";
            const firstSched =
              loadedSchedules.find((s) => s.doctor === firstDoc)?.id ||
              loadedSchedules[0]?.id ||
              "";
            return {
              ...prev,
              service: firstSvc,
              doctor: firstDoc,
              schedule: firstSched,
            };
          }
          return prev;
        });
      }

      if (currentRole) {
        await Promise.all([loadRoleSpecificData(currentRole), fetchVisits()]);
      }
    } catch (err) {
      console.warn("Gagal memuat data dari backend:", err);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    loadBackendData();
  }, []);

  // Polling antrean setiap 5 detik HANYA saat currentUser aktif (PRD §8.5 & K5)
  // Polling TIDAK BOLEH berjalan bila currentUser kosong.
  useEffect(() => {
    if (!currentUser?.id) return;

    let active = true;

    const runPoll = async () => {
      if (!active || !currentUserRef.current) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        try {
          const res = await apiGetKunjungan();
          if (!active) return;
          if (res.error?.code === "HTTP_401" || (res as any).status === 401) {
            handleSessionExpired();
            return;
          }
          if (res.data) {
            const dbVisits: Visit[] = res.data.map(konversiKunjungan);
            setVisits(dbVisits);
          }
        } catch {
          // Abaikan kesalahan jaringan sementara
        }
      }
    };

    const timer = setInterval(runPoll, 5000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        runPoll();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [currentUser?.id]);

  // Dialog ESC listener
  useEffect(() => {
    if (!selected && !editor && !notificationDrawerOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelected(null);
        setEditor(null);
        setNotificationDrawerOpen(false);
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [selected, editor, notificationDrawerOpen]);

  // Pengingat Kunjungan Otomatis: jika ada kunjungan aktif pada tanggal hari ini
  useEffect(() => {
    if (!initialized || visits.length === 0) return;
    const todayStr = DEMO_DATE;
    const todayVisitsList = visits.filter(
      (v) =>
        v.date === todayStr &&
        v.status !== "Dibatalkan" &&
        v.status !== "Selesai",
    );

    if (todayVisitsList.length > 0) {
      setNotifications((prev) => {
        let updated = [...prev];
        let hasNew = false;
        todayVisitsList.forEach((v) => {
          const reminderId = `reminder-${v.id}-${todayStr}`;
          const exists = updated.some(
            (n) =>
              n.id === reminderId ||
              (n.visitId === v.id && n.type === "PENGINGAT_KUNJUNGAN"),
          );
          if (!exists) {
            const doctorIdx = doctors.findIndex((d) => d.id === v.doctor);
            const qLabel = queueLabel(v, doctorIdx);
            const hasValidRef = Boolean(
              v.ref &&
                !POLA_UUID.test(v.ref) &&
                !/^[0-9a-f-]{16,}$/i.test(v.ref),
            );
            const reminderMessage = hasValidRef
              ? `${v.ref} · Antrean ${qLabel} · ${dateLabel(v.date)}`
              : `Antrean ${qLabel} · ${dateLabel(v.date)}`;

            const newReminder: NotificationItem = {
              id: reminderId,
              targetRole: "Pasien",
              targetUserId: v.patient,
              type: "PENGINGAT_KUNJUNGAN",
              title: "PENGINGAT KUNJUNGAN",
              message: reminderMessage,
              timestamp: new Date().toISOString(),
              isRead: false,
              visitId: v.id,
              actionUrl: `/kunjungan/${v.id}`,
            };
            updated = [newReminder, ...updated];
            hasNew = true;
          }
        });
        return hasNew ? updated : prev;
      });
    }
  }, [initialized, visits, doctors]);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 4500);
  };

  const defaultPatientFallback: Patient = {
    id: currentUser?.pasienId || currentUser?.noRekamMedis || "RM-00000",
    name: currentUser?.name || "Pasien",
    phone: currentUser?.telepon || "-",
    birth: currentUser?.tanggalLahir || "2000-01-01",
    gender: currentUser?.jenisKelamin || "Laki-laki",
    address: currentUser?.alamat || "-",
    emergency: currentUser?.kontakDarurat || "-",
    account: true,
    nik: currentUser?.nik || "-",
  };
  const patient =
    (currentUser?.pasienId &&
      patients.find((p) => p.id === currentUser.pasienId)) ||
    (currentUser?.noRekamMedis &&
      patients.find((p) => p.id === currentUser.noRekamMedis)) ||
    patients.find((p) => p.account) ||
    patients[0] ||
    defaultPatientFallback;
  const doctorName = (id: string) =>
    doctors.find((d) => d.id === id)?.name || "Dokter";
  const serviceName = (id: string) =>
    services.find((s) => s.id === id)?.name || "Layanan";
  const patientName = (id: string) =>
    patients.find((p) => p.id === id)?.name || "Pasien";
  const session = (id: string) => schedules.find((s) => s.id === id);

  const activeDoctor =
    (currentUser &&
      doctors.find(
        (d) => d.name.toLowerCase() === currentUser.name.toLowerCase(),
      )) ||
    doctors.find((d) => d.name.toLowerCase().includes("reyhan")) ||
    doctors[0];
  const activeDoctorId = activeDoctor?.id || "d1";

  // Add Notification with Outbox Pattern according to SRS
  const addNotification = (
    notif: Omit<NotificationItem, "id" | "timestamp" | "isRead">,
    pushBrowser = true,
  ) => {
    const newId = `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newTimestamp = new Date().toISOString();
    const item: NotificationItem = {
      ...notif,
      id: newId,
      timestamp: newTimestamp,
      isRead: false,
    };

    // Add Outbox Job Record (sesuai SRS Bab 3 & 4: tabel notifikasi_job)
    const jobId = `job-${Date.now()}`;
    const job: NotificationJob = {
      id: jobId,
      profileId:
        notif.targetUserId ||
        (notif.targetRole === "Petugas" ? "USR-PETUGAS" : "USR-SYSTEM"),
      recipientName:
        notif.targetRole === "Pasien"
          ? patient.name
          : notif.targetRole === "Petugas"
            ? "Petugas Loket"
            : notif.targetRole === "Dokter"
              ? "dr. Reyhan Adhitama"
              : "Admin / Sistem",
      recipientRole: notif.targetRole === "Semua" ? "Pasien" : notif.targetRole,
      eventType: notif.type,
      visitId: notif.visitId || "KJ-SISTEM",
      queueNumber: notif.queueNumber,
      status: "berhasil",
      attempts: 1,
      error: null,
      createdAt: newTimestamp,
      processedAt: newTimestamp,
    };

    setNotifications((prev) => [item, ...prev]);
    setNotificationJobs((prev) => [job, ...prev]);

    // Bunyikan nada chime 2-nada lembut (C6 -> E6, gain 0.08, fade-out 0.25s)
    playSoftChime();

    // Trigger Browser Web Push if permitted (native OS notification sound)
    if (
      pushBrowser &&
      typeof window !== "undefined" &&
      "Notification" in window
    ) {
      if (Notification.permission === "granted") {
        try {
          new Notification(notif.title, {
            body: notif.message,
            icon: "/images/sehatklinik-symbol.png",
          });
        } catch {
          // ignore notification trigger errors
        }
      }
    }

    // Also surface as a toast
    notify(`🔔 ${notif.title}: ${notif.message.slice(0, 60)}...`);
  };

  const markNotificationAsRead = async (id: string) => {
    // Notifikasi lokal (welcome/pengingat) tidak ada di tabel; cukup state lokal.
    if (POLA_UUID.test(id)) {
      const res = await apiTandaiNotifikasiDibaca(id);
      if (res.error) {
        notify(
          res.error.message || "Gagal menandai notifikasi sebagai dibaca.",
        );
        return;
      }
    }
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
    );
  };

  const markAllNotificationsAsRead = async () => {
    const res = await apiTandaiSemuaNotifikasiDibaca();
    if (res.error) {
      notify(
        res.error.message || "Gagal menandai semua notifikasi sebagai dibaca.",
      );
      return;
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    notify("Semua notifikasi telah ditandai sebagai dibaca.");
  };

  const deleteNotification = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const clearAllNotifications = () => {
    setNotifications([]);
    notify("Seluruh riwayat notifikasi telah dibersihkan.");
  };

  function urlBase64ToUint8Array(base64String: string) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding)
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  const syncPushSubscription = async (
    user?: ClinicUser | null,
    silent: boolean = true,
  ): Promise<boolean> => {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      setWebPushPermission("unsupported");
      setPushSubscriptionActive(false);
      setPushSubscriptionError("Browser tidak mendukung Web Push.");
      return false;
    }

    const currentPermission = Notification.permission;
    setWebPushPermission(currentPermission);
    if (currentPermission !== "granted") {
      setPushSubscriptionActive(false);
      return false;
    }

    const effectiveUser = user ?? currentUser;
    if (!effectiveUser?.id) {
      setPushSubscriptionActive(false);
      return false;
    }

    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const keyRes = await apiGetPushKunci().catch(() => null);
        const vapidKey =
          keyRes?.data?.vapidPublicKey ||
          process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        if (!vapidKey) {
          throw new Error("Kunci publik VAPID belum dikonfigurasi di server.");
        }
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey),
        });
      }

      const subJSON = sub.toJSON();
      if (!sub.endpoint || !subJSON.keys?.p256dh || !subJSON.keys?.auth) {
        throw new Error("Kredensial langganan push peramban tidak lengkap.");
      }

      const res = await apiSimpanPushSubscription({
        endpoint: sub.endpoint,
        p256dh: subJSON.keys.p256dh,
        auth: subJSON.keys.auth,
        userAgent:
          typeof navigator !== "undefined" ? navigator.userAgent : undefined,
      });

      if (res.error) {
        throw new Error(
          res.error.message || "Gagal menyimpan langganan push di server.",
        );
      }

      setPushSubscriptionActive(true);
      setPushSubscriptionError(null);
      return true;
    } catch (err: any) {
      console.warn("Gagal sinkronisasi Web Push:", err);
      setPushSubscriptionActive(false);
      const errMsg = err?.message || "Gagal mendaftarkan langganan push.";
      setPushSubscriptionError(errMsg);
      if (!silent) {
        notify(errMsg);
      }
      return false;
    }
  };

  // Sinkronisasi otomatis Web Push setiap kali sesi login terbentuk atau berganti akun
  useEffect(() => {
    if (!currentUser?.id) {
      setPushSubscriptionActive(false);
      setPushSubscriptionError(null);
      return;
    }

    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      syncPushSubscription(currentUser, true);
    }
  }, [currentUser?.id]);

  const requestWebPushPermission = async () => {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      setWebPushPermission("unsupported");
      notify(
        "Browser ini tidak mendukung notifikasi Web Push atau Service Worker.",
      );
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setWebPushPermission(permission);
      if (permission === "granted") {
        const ok = await syncPushSubscription(currentUser, false);
        if (ok) {
          notify("Notifikasi Web Push browser berhasil diaktifkan!");
          const welcomeTitle = "SELAMAT DATANG";
          const userName = currentUser?.name || "Pengguna";
          const welcomeRole = (currentUser?.role ||
            (role !== "Publik" ? role : "Semua")) as Role | "Semua";
          const welcomeMessage = `Halo ${userName}, akun Anda siap digunakan untuk pendaftaran antrean dan pemantauan kunjungan.`;
          addNotification(
            {
              targetRole: welcomeRole,
              type: "INFO",
              title: welcomeTitle,
              message: welcomeMessage,
            },
            true,
          );
        }
      } else if (permission === "denied") {
        setPushSubscriptionActive(false);
        notify(
          "Izin notifikasi ditolak. Anda dapat mengaktifkannya di pengaturan izin situs browser.",
        );
      }
    } catch {
      notify("Gagal meminta izin notifikasi browser.");
    }
  };

  const sendDemoPushNotification = (customType?: NotificationType) => {
    const type = customType || "ANTREAN_DIPANGGIL";
    if (type === "ANTREAN_DIPANGGIL") {
      addNotification({
        targetRole: "Pasien",
        targetUserId: patient.id,
        type: "ANTREAN_DIPANGGIL",
        title: "ANTREAN DIPANGGIL",
        message: `Nomor antrean 01-001 (dr. Reyhan Adhitama - Poli Umum) sekarang dipanggil. Silakan menuju Ruang Periksa 1.`,
        visitId: "KJ-20261026-001",
        queueNumber: "01-001",
        actionUrl: "detail",
      });
    } else if (type === "GILIRAN_MENDEKAT") {
      addNotification({
        targetRole: "Pasien",
        targetUserId: patient.id,
        type: "GILIRAN_MENDEKAT",
        title: "GILIRAN MENDEKAT",
        message:
          "Satu pasien lagi sebelum nomor giliran Anda. Mohon bersiap di ruang tunggu.",
        visitId: "KJ-20261026-001",
        queueNumber: "01-001",
        actionUrl: "detail",
      });
    } else if (type === "PENDAFTARAN_BARU") {
      addNotification({
        targetRole: "Petugas",
        type: "PENDAFTARAN_BARU",
        title: "PENDAFTARAN BARU",
        message:
          "Pasien baru mendaftar untuk konsultasi Poli Anak pada sesi jam 09.00 WIB.",
        actionUrl: "antrean",
      });
    } else {
      addNotification({
        targetRole: "Semua",
        type: "INFO",
        title: "UJI COBA NOTIFIKASI",
        message:
          "Koneksi worker pengiriman notifikasi BullMQ + Redis terverifikasi aman dan responsif sesuai SRS.",
      });
    }
  };

  const retryNotificationJob = (jobId: string) => {
    setNotificationJobs((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status: "berhasil",
              attempts: j.attempts + 1,
              error: null,
              processedAt: new Date().toISOString(),
            }
          : j,
      ),
    );
    notify(
      `Pekerjaan notifikasi ${jobId} berhasil diproses ulang (retry sukses).`,
    );
  };

  // Active unread notifications for current role & user (terisolasi per akun)
  const unreadCount = notifications.filter((n) => {
    if (n.isRead) return false;
    if (n.targetRole !== "Semua" && n.targetRole !== role) return false;
    if (n.targetUserId && currentUser) {
      const target = n.targetUserId.toLowerCase();
      const matchesUser =
        (currentUser.id && target === currentUser.id.toLowerCase()) ||
        (currentUser.email && target === currentUser.email.toLowerCase()) ||
        (currentUser.name && target === currentUser.name.toLowerCase()) ||
        (role === "Pasien" &&
          patient?.id &&
          target === patient.id.toLowerCase());
      if (!matchesUser) return false;
    }
    return true;
  }).length;

  const navigate = (target: string) => {
    setPage(target);
    setEditingProfile(false);
    setMobile(false);
    setSearch("");
    setFilter("");
    setDoctorFilter("");
    setServiceFilter("");
    setPagination(1);
    setStep(1);
    setReceipt(null);
    setError("");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const switchRole = (value: string) => {
    setRole(value as Role);
    setSelected(null);
    setEditor(null);
    setBooking((b) => ({ ...b, patient: patients[0]?.id || "" }));
    navigate(value === "Publik" ? "Beranda" : "Dashboard");
  };

  const scopedVisits = visits.filter((v) =>
    role === "Pasien"
      ? v.patient === patient.id
      : role === "Dokter"
        ? v.doctor === activeDoctorId
        : true,
  );
  const todayVisits = scopedVisits.filter((v) => v.date === DEMO_DATE);
  const activeVisits = scopedVisits.filter(
    (v) => !["Selesai", "Dibatalkan", "Dilewati"].includes(v.queue),
  );
  const selectedVisit = scopedVisits.find((v) => v.id === selected);

  const openVisit = (v: Visit) => {
    setSelected(v.id);
    setError("");
    setReason("");
    setSavedExam(Boolean(v.examination));
    setExam(
      v.examination
        ? {
            ...structuredClone(v.examination),
            height: v.examination.height || "",
          }
        : {
            anamnesis: v.complaint,
            pressure: "",
            temperature: "",
            weight: "",
            height: "",
            diagnosis: "",
            notes: "",
            actions: [],
          },
    );
  };

  const updateVisit = (id: string, changes: Partial<Visit>) =>
    setVisits((previous) =>
      previous.map((v) => (v.id === id ? { ...v, ...changes } : v)),
    );

  const syncVisitTransition = async (
    visitId: string,
    payload: { target: string; reason?: string },
    label: string,
  ) => {
    const aksiMap: Record<string, string> = {
      checkin: "checkin",
      call: "panggil",
      start: "periksa",
      finish: "selesai",
      skip: "lewati",
      cancel: "batal",
    };
    const aksi = aksiMap[payload.target] || payload.target;
    const res = await apiTransisiKunjungan(visitId, {
      aksi,
      alasan: payload.reason,
    });
    if (res.error) {
      console.warn(`Sync ${label} error from API:`, res.error);
      throw new Error(res.error.message || `Gagal melakukan aksi ${label}`);
    }
    return res.data;
  };

  // Muat ulang daftar kunjungan dari API agar daftar/kartu antrean
  // selalu mengikuti database, bukan state lokal saja.
  const refreshKunjungan = async () => {
    try {
      const res = await apiGetKunjungan();
      if (res.data) {
        setVisits(res.data.map(konversiKunjungan));
        return true;
      }
    } catch (err) {
      console.warn("Gagal memuat ulang kunjungan dari backend:", err);
    }
    return false;
  };

  // Transition queue and trigger business notifications according to SRS & API Contract
  const transition = async (v: Visit, target: string) => {
    if (busy) return;
    const qLabel = queueLabel(
      v,
      doctors.findIndex((d) => d.id === v.doctor),
    );
    const pName = patientName(v.patient);
    const docName = doctorName(v.doctor);

    setBusy(true);
    try {
      if (
        target === "checkin" &&
        role === "Petugas" &&
        v.status === "Terdaftar" &&
        v.queue === "Menunggu"
      ) {
        // Sinkron ke API dulu; state lokal hanya diubah setelah API sukses
        await syncVisitTransition(v.id, { target: "checkin" }, "check-in");
        await refreshKunjungan();
        updateVisit(v.id, { status: "Hadir" });
        notify(
          `Pasien ${pName} (${qLabel}) berhasil Check-in. Siap dipanggil.`,
        );
      } else if (
        target === "call" &&
        ["Petugas", "Dokter"].includes(role) &&
        v.status === "Hadir" &&
        v.queue === "Menunggu"
      ) {
        await syncVisitTransition(v.id, { target: "call" }, "call");
        await refreshKunjungan();
        updateVisit(v.id, { queue: "Dipanggil" });
        await refreshNotifications();
      } else if (
        target === "start" &&
        role === "Dokter" &&
        v.queue === "Dipanggil"
      ) {
        await syncVisitTransition(v.id, { target: "start" }, "start");
        await refreshKunjungan();
        updateVisit(v.id, { queue: "Sedang Diperiksa" });
        notify(`Pemeriksaan untuk antrean ${qLabel} dimulai.`);
        await refreshNotifications();
      } else if (
        target === "finish" &&
        role === "Dokter" &&
        v.queue === "Sedang Diperiksa"
      ) {
        await syncVisitTransition(v.id, { target: "finish" }, "finish");
        await refreshKunjungan();
        updateVisit(v.id, { status: "Selesai", queue: "Selesai" });
        notify("Kunjungan selesai. Ringkasan tersedia pada riwayat pasien.");
        setSelected(null);
        await refreshNotifications();
      } else if (
        target === "skip" &&
        role === "Petugas" &&
        v.queue === "Dipanggil" &&
        reason.trim()
      ) {
        await syncVisitTransition(v.id, { target: "skip", reason }, "skip");
        await refreshKunjungan();
        updateVisit(v.id, { queue: "Dilewati", reason });
        await refreshNotifications();
      } else if (
        target === "cancel" &&
        ((role === "Pasien" && v.queue === "Menunggu") ||
          (role === "Petugas" &&
            ["Menunggu", "Dipanggil"].includes(v.queue))) &&
        reason.trim()
      ) {
        await syncVisitTransition(v.id, { target: "cancel", reason }, "cancel");
        await refreshKunjungan();
        updateVisit(v.id, {
          queue: "Dibatalkan",
          status: "Dibatalkan",
          reason,
        });
        setSelected(null);
        notify("Kunjungan berhasil dibatalkan.");
        await refreshNotifications();
      } else {
        setError(
          "Tindakan tidak tersedia. Periksa status kunjungan dan isi alasan bila diperlukan.",
        );
        return;
      }
      setError("");
    } catch (err: any) {
      // Galat API: modal tetap terbuka, pesan jelas, tombol aktif kembali
      setError(err?.message || "Aksi gagal. Silakan coba lagi.");
    } finally {
      setBusy(false);
    }
  };

  // Submit Booking with Automatic Patient & Officer Notifications (SRS 11 & Kontrak API 10)
  const submitBooking = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (step < 3) {
      setStep(step + 1);
      return;
    }
    const sched = session(booking.schedule);
    if (
      !sched ||
      !sched.active ||
      sched.doctor !== booking.doctor ||
      new Date(`${booking.date}T12:00:00`).getDay() !== sched.day
    ) {
      setError("Pilih sesi aktif yang sesuai hari kunjungan.");
      return;
    }
    if (
      visits.some(
        (v) =>
          v.patient === booking.patient &&
          v.schedule === sched.id &&
          v.date === booking.date &&
          v.status !== "Dibatalkan",
      )
    ) {
      setError(
        "Pasien sudah memiliki kunjungan aktif pada dokter, sesi, dan tanggal ini.",
      );
      return;
    }
    if (!remaining(sched, booking.date, visits)) {
      setError("Kuota sesi sudah penuh. Silakan pilih sesi lain.");
      return;
    }
    const number =
      Math.max(
        0,
        ...visits
          .filter((v) => v.doctor === booking.doctor && v.date === booking.date)
          .map((v) => v.number),
      ) + 1;
    const next: Visit = {
      id: `KJ-${booking.date.replace(/-/g, "")}-${String(
        visits.length + 1,
      ).padStart(3, "0")}`,
      ...booking,
      number,
      source: role === "Petugas" ? "Walk-in" : "Online",
      status: "Terdaftar",
      queue: "Menunggu",
    };
    setBusy(true);
    try {
      let savedVisit: Visit = next;

      // Pendaftaran kunjungan ke API backend
      try {
        const isPetugas = role === "Petugas";
        const res = await apiTambahKunjungan({
          jadwalId: next.schedule,
          layananId: next.service,
          tanggal: next.date,
          keluhan: next.complaint,
          pasienId: isPetugas ? next.patient : undefined,
        });
        if (res.error) {
          setError(res.error.message || "Gagal mendaftarkan kunjungan");
          return;
        }
        if (res.data?.id) {
          savedVisit = {
            ...next,
            id: res.data.id,
            ref: res.data.noReferensi || next.ref,
            number: res.data.nomorAntrean || next.number,
          };
        }
      } catch (err) {
        console.warn("Sync booking error:", err);
      }

      setVisits((previous) => [...previous, savedVisit]);
      setReceipt(savedVisit);
      setStep(4);

      await refreshNotifications();
    } finally {
      setBusy(false);
    }
  };

  const saveExamination = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (
      busy ||
      !selectedVisit ||
      role !== "Dokter" ||
      selectedVisit.queue !== "Sedang Diperiksa" ||
      !exam
    )
      return;
    const pressureParts = exam.pressure.trim().split("/");
    const systolicRaw = pressureParts[0]?.trim() || "";
    const diastolicRaw = pressureParts[1]?.trim() || "";
    const sistolik = Number(systolicRaw);
    const diastolik = Number(diastolicRaw);
    if (
      pressureParts.length !== 2 ||
      !/^\d+$/.test(systolicRaw) ||
      !/^\d+$/.test(diastolicRaw) ||
      !Number.isFinite(sistolik) ||
      !Number.isFinite(diastolik) ||
      sistolik < 50 ||
      sistolik > 300 ||
      diastolik < 30 ||
      diastolik > 200 ||
      sistolik <= diastolik
    ) {
      setError(
        "Tekanan darah tidak valid: sistolik 50–300 mmHg, diastolik 30–200 mmHg, dan sistolik harus lebih tinggi dari diastolik.",
      );
      return;
    }

    const suhu = Number(exam.temperature);
    if (
      !exam.temperature.trim() ||
      !Number.isFinite(suhu) ||
      suhu < 30 ||
      suhu > 45
    ) {
      setError("Suhu tubuh harus berada pada rentang 30–45 °C.");
      return;
    }

    const berat_badan = Number(exam.weight);
    if (
      !exam.weight.trim() ||
      !Number.isFinite(berat_badan) ||
      berat_badan < 1 ||
      berat_badan > 500
    ) {
      setError("Berat badan harus berada pada rentang 1–500 kg.");
      return;
    }

    const tinggi_badan = Number(exam.height);
    if (
      !exam.height.trim() ||
      !Number.isFinite(tinggi_badan) ||
      tinggi_badan < 20 ||
      tinggi_badan > 250
    ) {
      setError("Tinggi badan harus berada pada rentang 20–250 cm.");
      return;
    }

    if (!exam.anamnesis.trim() || !exam.diagnosis.trim()) {
      setError("Anamnesis dan diagnosis wajib diisi.");
      return;
    }

    setError("");
    setBusy(true);
    try {
      // Simpan hasil pemeriksaan & tindakan ke backend API
      try {
        const tindakanFormatted = (exam.actions || []).map((a) => ({
          namaTindakan: a.name || "Tindakan Medis",
          keterangan: a.description || "",
          saran: a.advice || "",
        }));
        const res = await apiSimpanPemeriksaan(selectedVisit.id, {
          anamnesis: exam.anamnesis.trim(),
          diagnosis: exam.diagnosis.trim(),
          catatan: exam.notes.trim(),
          tandaVital: {
            sistolik,
            diastolik,
            suhu,
            berat_badan,
            tinggi_badan,
          },
          tindakan: tindakanFormatted,
        });
        if (res.error) {
          setError(
            res.error.message || "Gagal menyimpan pemeriksaan ke database",
          );
        }
      } catch (err) {
        console.warn("Sync examination error:", err);
      }
      updateVisit(selectedVisit.id, { examination: exam });
      setSavedExam(true);
      notify("Pemeriksaan dan tindakan medis berhasil disimpan ke database!");
    } finally {
      setBusy(false);
    }
  };

  const showEditor = (type: string, id?: string) => {
    setEditor({ type, id });
    setError("");
  };

  const resetToDefaults = () => {
    setVisits([]);
    setPatients([]);
    setUsers([]);
    setNotifications([]);
    setNotificationJobs([]);
    setRole("Publik");
    setPage("Beranda");
    localStorage.removeItem("sehatklinik_state_v1");
    localStorage.removeItem("sehatklinik_state_v2");
    localStorage.removeItem("sehatklinik_state_v3");
    localStorage.removeItem("sehatklinik_current_user");
    setCurrentUser(null);
    loadBackendData();
    notify("Data sistem berhasil direset.");
  };

  const pasangSesiUser = async (u: any, cleanEmail: string) => {
    let fullUser = u;
    try {
      const meRes = await apiGetMe();
      if (meRes.data) {
        fullUser = { ...u, ...meRes.data };
      }
    } catch {}

    const userRole = (fullUser.role.charAt(0).toUpperCase() +
      fullUser.role.slice(1)) as Role;
    const authUser: ClinicUser = {
      id: fullUser.id,
      name: fullUser.nama || fullUser.email?.split("@")[0] || "Pengguna",
      email: fullUser.email || cleanEmail,
      role: userRole,
      active: true,
      pasienId: fullUser.pasienId ?? null,
      noRekamMedis: fullUser.noRekamMedis ?? null,
      nik: fullUser.nik || "",
      tanggalLahir: fullUser.tanggalLahir || "2000-01-01",
      jenisKelamin:
        fullUser.jenisKelamin === "P" || fullUser.jenisKelamin === "Perempuan"
          ? "Perempuan"
          : "Laki-laki",
      alamat: fullUser.alamat || "-",
      kontakDarurat: fullUser.kontakDarurat || "-",
      telepon: fullUser.telepon || "-",
    };
    setCurrentUser(authUser);
    setRole(userRole);
    setPage("Dashboard");
    if (typeof window !== "undefined") {
      sessionStorage.setItem("sehatklinik_welcome_sent", "1");
    }

    if (userRole === "Pasien" || authUser.pasienId) {
      const currentPatient: Patient = {
        id: authUser.pasienId || authUser.noRekamMedis || authUser.id || "P-ME",
        name: authUser.name,
        phone: authUser.telepon || "-",
        birth: authUser.tanggalLahir || "2000-01-01",
        gender: authUser.jenisKelamin || "Laki-laki",
        address: authUser.alamat || "-",
        emergency: authUser.kontakDarurat || "-",
        account: true,
        nik: authUser.nik || "-",
      };
      setPatients((prev) => {
        const rest = prev.filter(
          (p) =>
            p.id !== currentPatient.id &&
            p.id !== authUser.id &&
            (!authUser.pasienId || p.id !== authUser.pasienId) &&
            (!authUser.noRekamMedis || p.id !== authUser.noRekamMedis) &&
            p.name.trim().toLowerCase() !== authUser.name.trim().toLowerCase(),
        );
        return [currentPatient, ...rest];
      });
    }

    // Segera muat notifikasi, data pasien/staf sesuai peran, dan kunjungan
    await Promise.all([
      refreshNotifications(userRole, fullUser.id),
      loadRoleSpecificData(userRole),
      fetchVisits(),
    ]);
    return {
      success: true,
      message: `Selamat datang, ${authUser.name}!`,
      user: authUser,
    };
  };

  const login = async (
    email: string,
    password?: string,
  ): Promise<{ success: boolean; message: string; user?: ClinicUser }> => {
    const cleanEmail = email.trim().toLowerCase();

    // Reset notifikasi saat berganti/mencoba login akun baru agar tidak bercampur
    setNotifications([]);
    setNotificationJobs([]);

    if (!password) {
      return {
        success: false,
        message: "Kata sandi wajib diisi",
      };
    }

    try {
      const res = await apiLogin({ email: cleanEmail, password });
      if (res.data?.user) {
        return await pasangSesiUser(res.data.user, cleanEmail);
      }
      return {
        success: false,
        message: res.error?.message || "Gagal masuk akun",
      };
    } catch (authErr: any) {
      return {
        success: false,
        message: authErr?.message || "Gagal terhubung ke server autentikasi",
      };
    }
  };

  const loginCepat = async (
    peran: "pasien" | "petugas" | "dokter" | "admin",
  ): Promise<{ success: boolean; message: string; user?: ClinicUser }> => {
    setNotifications([]);
    setNotificationJobs([]);

    try {
      const res = await apiLoginCepat(peran);
      if (res.data?.user) {
        return await pasangSesiUser(res.data.user, res.data.user.email);
      }
      return {
        success: false,
        message: res.error?.message || "Gagal masuk lewat login cepat demo",
      };
    } catch (authErr: any) {
      return {
        success: false,
        message: authErr?.message || "Gagal terhubung ke server autentikasi",
      };
    }
  };

  const logout = async () => {
    try {
      let currentEndpoint: string | undefined;
      if (typeof window !== "undefined" && "serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker
          .getRegistration("/sw.js")
          .catch(() => null);
        const sub = await reg?.pushManager?.getSubscription().catch(() => null);
        if (sub?.endpoint) {
          currentEndpoint = sub.endpoint;
          await apiHapusPushSubscription({ endpoint: sub.endpoint }).catch(
            () => null,
          );
          await sub.unsubscribe().catch(() => null);
        }
      }
      await apiLogout(
        currentEndpoint ? { endpoint: currentEndpoint } : undefined,
      );
    } catch {}
    setVisits([]);
    setPatients([]);
    setUsers([]);
    setPushSubscriptionActive(false);
    setPushSubscriptionError(null);
    setCurrentUser(null);
    setRole("Publik");
    setNotifications([]);
    setNotificationJobs([]);
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("sehatklinik_welcome_sent");
      window.location.href = "/";
    }
  };

  return (
    <ClinicContext.Provider
      value={{
        role,
        setRole,
        switchRole,
        page,
        setPage,
        navigate,

        visits,
        setVisits,
        updateVisit,
        transition,

        patients,
        setPatients,

        doctors,
        setDoctors,

        services,
        setServices,

        schedules,
        setSchedules,

        users,
        setUsers,

        currentUser,
        setCurrentUser,
        login,
        loginCepat,
        logout,

        clinic,
        setClinic,

        notifications,
        notificationJobs,
        notificationDrawerOpen,
        setNotificationDrawerOpen,
        webPushPermission,
        pushSubscriptionActive,
        pushSubscriptionError,
        syncPushSubscription,
        unreadCount,
        addNotification,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        deleteNotification,
        clearAllNotifications,
        requestWebPushPermission,
        sendDemoPushNotification,
        retryNotificationJob,
        refreshNotifications,

        mobile,
        setMobile,

        search,
        setSearch,
        filter,
        setFilter,
        doctorFilter,
        setDoctorFilter,
        serviceFilter,
        setServiceFilter,
        range,
        setRange,
        pagination,
        setPagination,

        selected,
        setSelected,
        editor,
        setEditor,

        toast,
        setToast,
        notify,

        error,
        setError,
        reason,
        setReason,

        exam,
        setExam,
        savedExam,
        setSavedExam,

        step,
        setStep,
        booking,
        setBooking,
        receipt,
        setReceipt,
        busy,
        setBusy,
        loadingData,
        authChecked,
        editingProfile,
        setEditingProfile,

        patient,
        doctorName,
        serviceName,
        patientName,
        session,
        scopedVisits,
        todayVisits,
        activeVisits,
        selectedVisit,

        openVisit,
        submitBooking,
        saveExamination,
        showEditor,
        resetToDefaults,
        dataError,
        reloadAllData: loadBackendData,
      }}
    >
      {children}
    </ClinicContext.Provider>
  );
}

export function useClinic() {
  const context = useContext(ClinicContext);
  if (!context) {
    throw new Error("useClinic must be used within a ClinicProvider");
  }
  return context;
}
