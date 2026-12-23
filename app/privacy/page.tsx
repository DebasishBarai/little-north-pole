import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: `Privacy Policy · ${SITE.name}` };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        {SITE.name} ({SITE.url.replace("https://", "")}) is run by {SITE.owner}, an individual based in {SITE.location}. This policy explains what we collect when you order a
        personalized Santa video and printables, and what we do with it.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <b>Details you type for the video and letter:</b> your child&apos;s first name, and optionally their age, hometown, pet&apos;s name, one good thing they did, something they
          are working on and their wish. These are provided by you, the parent or guardian, not by the child.
        </li>
        <li>
          <b>A photo of your child, if you choose to add one.</b> It is optional and is used only to place their picture in the video and on the letter and certificate.
        </li>
        <li>
          <b>Your email address</b>, used for your receipt and to help you find your order again.
        </li>
        <li>
          <b>Payment information</b>, which goes from your browser straight to our payment provider, Polar (polar.sh), and its card processor, Stripe. Card details are typed into a
          secure form run by Stripe on our checkout page. We never see or store them. We also pass Polar your IP address, so it can tell your country for sales tax.
        </li>
        <li>
          <b>Basic, anonymous usage data</b> such as pages visited, collected by Vercel Web Analytics (no cookies) and by the Ship or Die hackathon traffic checker, which counts
          visits so the contest can verify traffic sources.
        </li>
        <li>
          <b>Advertising measurement:</b> we use the Meta Pixel, which sets cookies and tells Meta (Facebook and Instagram) which pages you visited, when you started checkout and
          when an order was completed, with its price. It helps us see whether our ads work and show them to people likely to be interested. We never send your child&apos;s
          details or your email to Meta. You can control this in your browser&apos;s cookie settings or in your Facebook ad preferences.
        </li>
      </ul>

      <h2>How we use it</h2>
      <p>
        We use your child&apos;s details only to make your video and printables, and your email only to deliver your order and answer support questions. We do not send marketing
        emails, we do not create accounts, and we never sell your information. Apart from the Meta Pixel measurement described above, we do not share it for advertising.
      </p>

      <h2>Where it is stored</h2>
      <p>
        While you fill in the form and watch the preview, the details stay in your own browser so you don&apos;t lose them, and nothing is sent to us. When you check out, the
        letter details are saved with your order at Polar so your download link keeps working. The video is made in your own browser, and the PDF is generated on demand and not
        stored. The website is hosted by Vercel.
      </p>
      <p>
        If you add a photo, it is shrunk and cropped on your own device and kept only in your browser on that device, so your order page remembers it. It is sent to our server only
        while your PDF is being made, used in memory for that one file, and never saved, logged or shared with Polar, Meta or anyone else. You can remove it anytime with the Remove
        button on the form or your order page, and your browser clears it after 60 days.
      </p>

      <h2>How long we keep it</h2>
      <p>Order details are kept for as long as Polar keeps the payment record, which tax and accounting rules require. You can ask us to remove the letter details sooner.</p>

      <h2>Children&apos;s privacy</h2>
      <p>
        Our service is for parents and guardians. We do not knowingly collect information directly from children, and we only collect the minimum a parent chooses to share to
        personalize the letter. A parent or guardian can ask us to delete their child&apos;s details at any time by emailing {SITE.email}.
      </p>

      <h2>Your rights</h2>
      <p>You can ask to see, correct or delete the information we hold about your order. Email {SITE.email} from the address you used at checkout and we will reply within 7 days.</p>

      <h2>Changes</h2>
      <p>If we change this policy, we will update the date at the top of this page.</p>
    </LegalPage>
  );
}
