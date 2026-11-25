"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useConvexAuth, useMutation } from "convex/react"
import { ConvexError } from "convex/values"
import { api } from "../../../../convex/_generated/api"
import { authClient } from "@/lib/auth-client"
import { Button } from "@/components/ui/button"

export function AcceptInvitation({ token, email, signIn }: { token: string; email: string; signIn: string }) {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const accept = useMutation(api.workspace.team.acceptInvite)
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  async function join() {
    setError("")
    setBusy(true)
    try {
      await accept({ token })
      router.replace("/dashboard")
      router.refresh()
    } catch (error) {
      setError(error instanceof ConvexError && typeof error.data?.message === "string"
        ? error.data.message : "Could not join the workspace. Try again.")
      setBusy(false)
    }
  }
  return <>
    <p className="text-sm text-muted-foreground">Signed in as {email}. Accept to join and open the workspace.</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button onClick={join} disabled={isLoading || !isAuthenticated} loading={busy}>Accept invitation</Button>
      <Button variant="outline" disabled={busy} onClick={async () => {
        const { error } = await authClient.signOut()
        if (error) setError("Could not switch accounts. Try again.")
        else window.location.assign(signIn)
      }}>Use a different account</Button>
    </div>
  </>
}
