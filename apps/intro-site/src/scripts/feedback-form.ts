const form = document.querySelector<HTMLFormElement>("#feedback-form");
const statusEl = document.querySelector<HTMLElement>("#feedback-status");
const submit = document.querySelector<HTMLButtonElement>("#feedback-submit");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function setStatus(message: string, kind: "ok" | "err" | "") {
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.className = `status${kind ? ` ${kind}` : ""}`;
}

function selected(name: string): string {
  return form?.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value ?? "";
}

if (form && submit) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;

    const idea = selected("idea");
    const intent = selected("intent");
    const concern = form.querySelector<HTMLTextAreaElement>("#concern")?.value ?? "";
    const email = form.querySelector<HTMLInputElement>("#email")?.value.trim() ?? "";
    const company = form.querySelector<HTMLInputElement>("#company")?.value ?? "";

    if (!idea || !intent) {
      setStatus("Bạn chọn giúp mình hai câu bắt buộc nhé.", "err");
      form.querySelector<HTMLInputElement>(!idea ? 'input[name="idea"]' : 'input[name="intent"]')?.focus();
      return;
    }
    if (concern.length > 1000) {
      setStatus("Phần băn khoăn tối đa 1000 ký tự.", "err");
      return;
    }
    if (email && (email.length > 254 || !EMAIL_PATTERN.test(email))) {
      setStatus("Email chưa đúng định dạng.", "err");
      return;
    }

    submit.disabled = true;
    setStatus("Đang gửi góp ý...", "");

    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idea, intent, concern, email, company }),
      });
      const payload = (await response.json().catch(() => null)) as { ok?: boolean } | null;
      if (!response.ok || !payload?.ok) {
        throw new Error("send_failed");
      }
      form.reset();
      setStatus("Cảm ơn bạn đã góp ý. Mình đã nhận được rồi.", "ok");
    } catch {
      setStatus("Chưa gửi được. Bạn thử lại giúp mình nhé.", "err");
    } finally {
      submit.disabled = false;
    }
  });
}
