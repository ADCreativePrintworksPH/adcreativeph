
export default function FAQPage() {
  const faqs = [
    {
      question: "What is ADCreativePH?",
      answer:
        "ADCreativePH is an online platform offering digital products, creative services, AI music services, affiliate recommendations, and business promotional opportunities.",
    },
    {
      question: "How can I purchase a digital product?",
      answer:
        "Browse the available products, choose your preferred item or plan, and follow the checkout instructions. Make sure your name and email address are correct before submitting your order.",
    },
    {
      question: "What payment methods are accepted?",
      answer:
        "We may accept payments through supported methods such as GCash and Maya. Please follow the payment instructions displayed during checkout.",
    },
    {
      question: "How do I confirm my payment?",
      answer:
        "After making your payment, submit the requested payment details or proof through the checkout process. Your order will remain pending until our team verifies the payment.",
    },
    {
      question: "How long does payment verification take?",
      answer:
        "Verification time may vary depending on order volume and the availability of payment information. Please make sure your submitted payment proof is clear and readable.",
    },
    {
      question: "How will I receive my digital product?",
      answer:
        "Depending on the product, delivery may be through a secure download link, an uploaded file, email instructions, or a Google Drive link.",
    },
    {
      question: "Where can I find my purchased products?",
      answer:
        "If your purchase is connected to your customer account, sign in and check your customer dashboard for available order and delivery information. You may also follow the instructions sent to your registered email address.",
    },
    {
      question: "What should I do if my download link does not work?",
      answer:
        "Check your internet connection and make sure you are using the correct email or access account. If the problem continues, contact customer support with your order reference.",
    },
    {
      question: "Can I order customized AI music?",
      answer:
        "Yes, if a customized AI music package is available on the website. Review the package details and provide the required information when placing your order.",
    },
    {
      question: "Can I cancel an order?",
      answer:
        "Cancellation requests are reviewed based on payment status, order progress, and the type of product or service. Please contact us as soon as possible and review our Refund and Cancellation Policy.",
    },
    {
      question: "Are digital product purchases refundable?",
      answer:
        "Refund requests are reviewed individually. Duplicate payments, incorrect charges, missing files, or genuine delivery problems may be considered. Please see our Refund and Cancellation Policy for more information.",
    },
    {
      question: "How can I contact ADCreativePH?",
      answer:
        "You may contact us through the customer support channels or social media links published on our website. Include your order reference when asking about a purchase.",
    },
  ];

  return (
    <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50">
      <section className="mx-auto max-w-5xl px-6 py-16">
        <div className="rounded-3xl border border-pink-100 bg-white p-8 shadow-sm md:p-12">
          <p className="text-sm font-bold uppercase tracking-widest text-emerald-800">
            ADCreativePH Customer Help
          </p>

          <h1 className="mt-4 text-4xl font-black text-emerald-950 md:text-5xl">
            Frequently Asked Questions
          </h1>

          <p className="mt-5 text-lg leading-relaxed text-slate-600">
            Find answers to common questions about our digital products,
            payments, orders, delivery, and services.
          </p>

          <div className="mt-10 space-y-4">
            {faqs.map((faq, index) => (
              <details
                key={index}
                className="group rounded-2xl border border-pink-100 bg-pink-50/50 p-5 transition hover:border-emerald-200 hover:bg-emerald-50/50"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold text-emerald-950">
                  <span>{faq.question}</span>
                  <span className="text-xl text-emerald-800 transition group-open:rotate-45">
                    +
                  </span>
                </summary>

                <p className="mt-4 border-t border-pink-100 pt-4 leading-7 text-slate-600">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>

          <div className="mt-10 rounded-2xl bg-emerald-50 p-6">
            <h2 className="text-xl font-bold text-emerald-950">
              Still Need Help?
            </h2>
            <p className="mt-2 leading-7 text-slate-600">
              If you cannot find the answer you need, please contact our
              customer support team.
            </p>
            <a
              href="/contact"
              className="mt-5 inline-flex rounded-xl bg-emerald-900 px-6 py-3 font-bold text-white transition hover:bg-emerald-800"
            >
              Contact Support
            </a>
          </div>

          <div className="mt-8 border-t border-pink-100 pt-6">
            <a
              href="/"
              className="inline-flex rounded-xl border border-emerald-200 px-6 py-3 font-bold text-emerald-900 transition hover:bg-emerald-50"
            >
              Back to Homepage
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
