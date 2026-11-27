function escapeHtml(value: string) {
    return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

export function verificationEmail(otp: string, siteUrl: string, type: "email-verification" | "sign-in" = "email-verification") {
    const resetUrl = new URL("/auth/forgot-password", siteUrl).href;
    const subject = type === "sign-in" ? "Your Culio sign-in code" : "Your Culio verification code";
    const instruction = type === "sign-in" ? "Enter this code to sign in to Culio." : "Enter this temporary verification code to continue:";
    return {
        subject,
        text: `Culio\n\n${instruction}\n${otp}\n\nThis code expires in 10 minutes. If you didn't request it, you can ignore this email. You can reset your password at ${resetUrl}\n\nBest,\nThe Culio team`,
        html: `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;padding:0;background:#ffffff;color:#3f414b;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px"><tr><td style="padding:28px 32px 32px">
<h1 style="margin:0 0 38px;color:#101010;font-size:32px;line-height:40px;font-weight:700;letter-spacing:-1px">Culio</h1>
<p style="margin:0 0 24px;font-size:16px;line-height:25px">${instruction}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:24px;background:#f3f3f3;border-radius:16px;color:#626262;font-family:Consolas,Menlo,monospace;font-size:26px;line-height:36px;letter-spacing:1px">${escapeHtml(otp)}</td></tr></table>
<p style="margin:24px 0 0;font-size:16px;line-height:25px">This code expires in 10 minutes.</p>
<p style="margin:16px 0 0;font-size:16px;line-height:25px">If you didn't request this code, you can ignore this email or <a href="${escapeHtml(resetUrl)}" style="color:#0066ff;text-decoration:underline">reset your password</a>.</p>
<p style="margin:40px 0 0;color:#8c8c8c;font-size:13px;line-height:20px">Best,<br>The Culio team</p>
</td></tr></table>
</td></tr></table>
</body></html>`,
    };
}
