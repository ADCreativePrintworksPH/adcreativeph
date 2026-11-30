
export default function RefundPolicyPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50 px-6 py-16">
      <div className="mx-auto max-w-4xl">
        <a
          href="/"
          className="text-sm font-bold text-emerald-800 hover:underline"
        >
          ← Back to Home
        </a>

        <section className="mt-8 rounded-3xl border border-pink-100 bg-white p-6 shadow-sm sm:p-10">
          <p className="text-sm font-bold uppercase tracking-widest text-emerald-800">
            ADCreativePH Policies
          </p>

          <h1 className="mt-3 text-3xl font-black text-slate-800 sm:text-4xl">
            No Return, No Refund Policy
          </h1>

          <p className="mt-3 text-sm text-slate-400">
            Last Updated: November 30, 2026
          </p>

          <div className="mt-8 space-y-7 text-sm leading-7 text-slate-600">
            <section>
              <h2 className="text-xl font-bold text-emerald-950">
                1. Digital Products Are Non-Returnable
              </h2>
              <p className="mt-2">
                ADCreativePH primarily offers digital products, downloadable
                files, templates, ebooks, digital tools, and other electronic
                content. Since these products are delivered electronically
                and cannot be physically returned, all successfully delivered,
                downloaded, or accessed digital products are generally
                non-returnable and non-refundable.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-emerald-950">
                2. No Refund After Successful Delivery
              </h2>
              <p className="mt-2">
                Once a digital product has been successfully delivered,
                downloaded, or made accessible to the customer, the purchase
                is considered final. Refunds will not be granted for reasons
                including:
              </p>
              <ul className="mt-3 list-disc space-y-2 pl-6">
                <li>Change of mind after purchase.</li>
                <li>Customer no longer needs or wants the product.</li>
                <li>Accidental purchase or incorrect selection by the customer.</li>
                <li>Failure to read the product description or requirements.</li>
                <li>Incompatibility caused by the customer's device or software
                  when the requirements were properly disclosed.</li>
                <li>Failure to follow the provided instructions.</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl font-bold text-emerald-950">
                3. Eligible Exceptions
              </h2>
              <p className="mt-2">
                Although purchases are generally final, ADCreativePH may
                review refund or replacement requests in the following cases:
              </p>
              <ul className="mt-3 list-disc space-y-2 pl-6">
                <li>The customer was charged more than once for the same order.</li>
                <li>The wrong digital product was delivered due to our error.</li>
                <li>The purchased file is corrupted, incomplete, or inaccessible
                  because of a verified issue on our side.</li>
                <li>The product has a substantial technical defect that we
                  cannot reasonably fix or replace.</li>
                <li>Another remedy is required under applicable law.</li>
              </ul>
              <p className="mt-3">
                Depending on the situation, ADCreativePH may provide a
                replacement file, corrected access, or an appropriate refund.
                Each request will be reviewed individually.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-emerald-950">
                4. Customized AI Music and Creative Services
              </h2>
              <p className="mt-2">
                Customized AI Music and other personalized creative services
                require time and production work. Cancellation and refund
                requests will be evaluated based on the current production
                status and work already completed.
              </p>
              <p className="mt-2">
                Once the customized output has been completed and delivered,
                the order is generally non-refundable, except where an
                eligible issue or applicable law requires otherwise.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-emerald-950">
                5. Monthly Plans and Subscriptions
              </h2>
              <p className="mt-2">
                Customers should review the plan details before purchasing.
                Cancellation of a monthly plan will prevent future renewals
                where applicable, but does not automatically entitle the
                customer to a refund for a payment already processed or for
                a period of access already provided.
              </p>
              <p className="mt-2">
                Billing errors, duplicate charges, and legally required
                refunds may be reviewed separately.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-emerald-950">
                6. Payment Verification
              </h2>
              <p className="mt-2">
                Payments through GCash, Maya, or other supported payment
                methods must be verified before an order is approved.
                Submitting a payment screenshot or proof does not by itself
                guarantee order approval.
              </p>
              <p className="mt-2">
                If you accidentally submit duplicate payment proofs or believe
                you were charged more than once, contact our support team
                with your order details.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-emerald-950">
                7. How to Submit a Request
              </h2>
              <p className="mt-2">
                For eligible concerns, contact ADCreativePH through our
                Contact Support page. Please provide:
              </p>
              <ul className="mt-3 list-disc space-y-2 pl-6">
                <li>Your full name and order email address.</li>
                <li>Order or tracking reference.</li>
                <li>Payment proof, if relevant.</li>
                <li>A clear explanation of the issue.</li>
                <li>Screenshots or other supporting evidence, if available.</li>
              </ul>
              <p className="mt-3">
                We will review the request and respond using the contact
                information provided.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-emerald-950">
                8. Consumer Rights
              </h2>
              <p className="mt-2">
                Nothing in this policy is intended to remove or limit any
                consumer rights or remedies that cannot legally be excluded
                under applicable Philippine laws and regulations.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-emerald-950">
                9. Contact Support
              </h2>
              <p className="mt-2">
                For questions about this policy or an order, please visit
                our Contact Support page.
              </p>
              <a
                href="/contact"
                className="mt-3 inline-block rounded-xl bg-emerald-950 px-5 py-3 font-bold text-white transition hover:bg-emerald-800"
              >
                Contact ADCreativePH →
              </a>
            </section>
          </div>
        </section>
      </div>
    </main>
  );
}
