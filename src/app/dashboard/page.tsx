"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useClinic } from "@/context/ClinicContext"
import ClinicWorkspace from "@/components/ClinicWorkspace"
import Icon from "@/components/Icon"

export default function DashboardPage() {
  const router = useRouter()
  const { currentUser, role, authChecked, isAuthLoading } = useClinic()

  useEffect(() => {
    // Tunggu cek sesi (GET /api/auth/me) selesai agar redirect tidak memakai role lama
    if (!authChecked || isAuthLoading) return
    if (typeof window !== "undefined") {
      const search = window.location.search
      if (!currentUser) {
        router.replace(`/login?redirect=${encodeURIComponent(`/dashboard${search}`)}`)
        return
      }
      const resolvedRole = currentUser.role || role
      if (resolvedRole === "Admin") {
        router.replace(`/admin${search}`)
      } else if (resolvedRole === "Petugas") {
        router.replace(`/petugas${search}`)
      } else if (resolvedRole === "Dokter") {
        router.replace(`/dokter-dashboard${search}`)
      } else {
        router.replace(`/pasien${search}`)
      }
    }
  }, [currentUser, role, authChecked, isAuthLoading, router])

  return <ClinicWorkspace Icon={Icon} initialPage="Dashboard" initialRole="Pasien" />
}
