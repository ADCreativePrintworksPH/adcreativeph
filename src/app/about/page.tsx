
export default function AboutPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50">
      <section className="mx-auto max-w-5xl px-6 py-16">
        <div className="rounded-3xl border border-pink-100 bg-white p-8 shadow-sm md:p-12">
          <p className="text-sm font-bold uppercase tracking-widest text-emerald-800">
            Welcome to ADCreativePH
          </p>

          <h1 className="mt-4 text-4xl font-black text-emerald-950 md:text-5xl">
            About Us
          </h1>

          <p className="mt-6 text-lg leading-relaxed text-slate-600">
            Your Digital Products. Your Business. Your Future.
          </p>

          <div className="mt-8 space-y-5 leading-8 text-slate-700">
            <p>
              ADCreativePH is an online platform created to help individuals,
              creators, and businesses discover useful digital products and
              creative solutions.
            </p>

            <p>
              We aim to make digital resources more accessible through a
              convenient online marketplace where customers can explore
              digital products, creative services, and other business
              opportunities.
            </p>

            <h2 className="pt-4 text-2xl font-bold text-emerald-900">
              What We Offer
            </h2>

            <ul className="list-disc space-y-2 pl-6">
              <li>Digital products, templates, and downloadable resources</li>
              <li>AI music and customized creative services</li>
              <li>Affiliate product recommendations</li>
              <li>Business promotions and advertising opportunities</li>
              <li>Other creative and digital solutions</li>
            </ul>

            <h2 className="pt-4 text-2xl font-bold text-emerald-900">
              Our Mission
            </h2>

            <p>
              Our mission is to provide accessible digital resources and
              creative opportunities that help people learn, create, and grow
              their businesses.
            </p>

            <h2 className="pt-4 text-2xl font-bold text-emerald-900">
              Our Commitment
            </h2>

            <p>
              We strive to provide a convenient customer experience, clear
              product information, and responsive support. We continuously
              work to improve our platform and the services we offer.
            </p>
          </div>

          <div className="mt-10 border-t border-pink-100 pt-6">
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
