
export default function ContactPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50">
      <section className="mx-auto max-w-5xl px-6 py-16">
        <div className="rounded-3xl border border-pink-100 bg-white p-8 shadow-sm md:p-12">
          <p className="text-sm font-bold uppercase tracking-widest text-emerald-800">
            ADCreativePH Customer Care
          </p>

          <h1 className="mt-4 text-4xl font-black text-emerald-950 md:text-5xl">
            Contact Us
          </h1>

          <p className="mt-5 text-lg leading-relaxed text-slate-600">
            Need help with an order, payment, digital product, or creative
            service? We are here to help.
          </p>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-pink-100 bg-pink-50 p-6">
              <div className="text-3xl">📦</div>
              <h2 className="mt-4 text-xl font-bold text-emerald-950">
                Order Support
              </h2>
              <p className="mt-2 leading-7 text-slate-600">
                Questions about order status, payment verification, or digital
                product delivery? Include your order or tracking reference
                when contacting us.
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-6">
              <div className="text-3xl">💳</div>
              <h2 className="mt-4 text-xl font-bold text-emerald-950">
                Payment Assistance
              </h2>
              <p className="mt-2 leading-7 text-slate-600">
                Need assistance with GCash, Maya, payment proof, or a
                transaction concern? Please provide your payment date and
                available transaction reference.
              </p>
            </div>

            <div className="rounded-2xl border border-pink-100 bg-pink-50 p-6">
              <div className="text-3xl">🎵</div>
              <h2 className="mt-4 text-xl font-bold text-emerald-950">
                Creative Services
              </h2>
              <p className="mt-2 leading-7 text-slate-600">
                For questions about AI music packages, customized creative
                work, or service requirements, please include the package
                or service you are interested in.
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-6">
              <div className="text-3xl">🤝</div>
              <h2 className="mt-4 text-xl font-bold text-emerald-950">
                Business Inquiries
              </h2>
              <p className="mt-2 leading-7 text-slate-600">
                Interested in affiliate opportunities, business promotions,
                or partnerships? Please send us the details of your inquiry
                through our available social channels.
              </p>
            </div>
          </div>

          <div className="mt-10 rounded-2xl border border-pink-100 bg-white p-6">
            <h2 className="text-2xl font-bold text-emerald-950">
              How to Get Support
            </h2>
            <ol className="mt-5 list-decimal space-y-3 pl-6 leading-7 text-slate-600">
              <li>Visit our homepage and check the available social links.</li>
              <li>Send us a message explaining your concern.</li>
              <li>Include your registered email and order reference, if applicable.</li>
              <li>Wait for our response through the contact channel you used.</li>
            </ol>
            <p className="mt-5 rounded-xl bg-pink-50 p-4 text-sm leading-6 text-slate-600">
              For your security, never send your account password, GCash or
              Maya PIN, or one-time verification code to anyone.
            </p>
          </div>

          <div className="mt-10 border-t border-pink-100 pt-8">
            <h2 className="text-xl font-bold text-emerald-950">
              Helpful Pages
            </h2>
            <div className="mt-5 flex flex-wrap gap-3">
              <a href="/faq" className="rounded-xl border border-pink-200 bg-pink-50 px-4 py-3 text-sm font-bold text-emerald-900 hover:bg-pink-100">
                FAQ
              </a>
              <a href="/about" className="rounded-xl border border-pink-200 bg-pink-50 px-4 py-3 text-sm font-bold text-emerald-900 hover:bg-pink-100">
                About Us
              </a>
              <a href="/privacy-policy" className="rounded-xl border border-pink-200 bg-pink-50 px-4 py-3 text-sm font-bold text-emerald-900 hover:bg-pink-100">
                Privacy Policy
              </a>
              <a href="/terms-and-conditions" className="rounded-xl border border-pink-200 bg-pink-50 px-4 py-3 text-sm font-bold text-emerald-900 hover:bg-pink-100">
                Terms and Conditions
              </a>
              <a href="/refund-policy" className="rounded-xl border border-pink-200 bg-pink-50 px-4 py-3 text-sm font-bold text-emerald-900 hover:bg-pink-100">
                Refund Policy
              </a>
            </div>
          </div>

          <div className="mt-10">
            <a
              href="/"
              className="inline-flex rounded-xl bg-emerald-900 px-6 py-3 font-bold text-white transition hover:bg-emerald-800"
            >
              Back to Homepage
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
