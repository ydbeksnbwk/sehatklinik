"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { useClinic } from "@/context/ClinicContext"
import ClinicWorkspace from "@/components/ClinicWorkspace"
import Icon from "@/components/Icon"

export default function LoginPage() {
  const router = useRouter()
  const { currentUser, role, authChecked, isAuthLoading } = useClinic()
  const redirectedRef = useRef(false)

  const activeRole = currentUser?.role || (role !== "Publik" ? role : null)

  useEffect(() => {
    if (!authChecked || isAuthLoading || redirectedRef.current) return
    if (currentUser && activeRole && activeRole !== "Publik") {
      redirectedRef.current = true
      const roleRoutes: Record<string, string> = {
        Admin: "/admin",
        Petugas: "/petugas",
        Dokter: "/dokter-dashboard",
        Pasien: "/pasien",
      }
      const search = typeof window !== "undefined" ? window.location.search : ""
      const redirectParam = new URLSearchParams(search).get("redirect")
      const dest =
        redirectParam && redirectParam.startsWith("/") && !redirectParam.startsWith("//")
          ? redirectParam
          : roleRoutes[activeRole] || "/pasien"
      router.refresh()
      router.replace(dest)
    }
  }, [currentUser, activeRole, authChecked, isAuthLoading, router])

  // Tampilkan loading saat pengecekan sesi awal belum selesai agar tidak berkedip ke form login atau beranda
  if (!authChecked) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f8fafc",
          fontFamily: "'DM Sans', sans-serif",
          color: "#475569",
          fontSize: "14px",
        }}
      >
        Memeriksa sesi akun...
      </div>
    )
  }

  // Jangan render halaman publik jika pengguna sudah memiliki peran aktif agar tidak flicker/mental ke '/'
  if (!isAuthLoading && currentUser && activeRole && activeRole !== "Publik") {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f8fafc",
          fontFamily: "'DM Sans', sans-serif",
          color: "#475569",
          fontSize: "14px",
        }}
      >
        Mengalihkan ke dashboard...
      </div>
    )
  }

  return <ClinicWorkspace Icon={Icon} initialPage="Login" initialRole="Publik" />
}
