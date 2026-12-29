import { ObfuscatedEmail } from "@/components/ui/obfuscated-email"
import { Metadata } from "next"
import { generateSEO } from "@/lib/seo"
import { LegalPage, type LegalSection } from "@/components/site-v2/pages/legal"


export const metadata: Metadata = generateSEO({
    title: "Privacy Policy",
    description:
        "Turn One Privacy Policy - Learn how we protect your data and privacy while using our F1 live timing and telemetry platform. Transparent data handling and security practices.",
    url: "/privacy",
    keywords: [
        "F1 privacy policy",
        "data protection",
        "user privacy",
        "GDPR compliance",
    ],
})

const EFFECTIVE_DATE = "January 1, 2027"
const LAST_UPDATED = "December 23, 2026"
const VERSION = "v2.1"

const sections: LegalSection[] = [
    {
        id: "introduction",
        title: "Introduction",
        body: (
            <>
                <p>
                    Turn One (&ldquo;Turn One&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;, or &ldquo;our&rdquo;) respects
                    your privacy and is committed to protecting your personal information. This Privacy Policy
                    describes how we collect, use, disclose, and safeguard information when you use our sim racing
                    telemetry, F1 data, prediction, and entertainment platform, including our website, the Turn One
                    Link desktop app, mobile applications, APIs, and related services (collectively, the
                    &ldquo;Service&rdquo;).
                </p>
                <p>
                    For the purposes of EU and UK data protection law, the data controller is Turn One, established in
                    Romania. For all privacy enquiries, exercise of rights, or complaints, please contact{" "}
                    <ObfuscatedEmail user="contact" domain="t1f1.com" />.
                </p>
                <p>
                    By accessing or using the Service, you confirm that you have read and understood this Privacy
                    Policy. If you do not agree, please do not use the Service.
                </p>
            </>
        ),
    },
    {
        id: "information-we-collect",
        title: "Information We Collect",
        body: (
            <>
                <h3>2.1 Information You Provide</h3>
                <ul>
                    <li>Account information (display name, email address, username, hashed password);</li>
                    <li>Profile information (avatar, biography, country, preferences);</li>
                    <li>Payment information processed by our payment processors (we do not store full card numbers);</li>
                    <li>User-generated content (predictions, trivia answers, messages, support requests);</li>
                    <li>Communications you send to us.</li>
                </ul>

                <h3>2.2 Information We Collect Automatically</h3>
                <ul>
                    <li>Log data: IP address, browser and OS type, referrer, pages viewed, timestamps;</li>
                    <li>Device data: hardware model, OS version, language, and (where permitted) device identifiers;</li>
                    <li>Service usage: feature usage, click events, prediction history, trivia attempts, level/XP events;</li>
                    <li>Diagnostic data: crash logs, error reports, and performance metrics.</li>
                </ul>

                <h3>2.3 Laps Recorded by Turn One Link</h3>
                <p>
                    Turn One Link runs on your PC. While you drive one of the sims it supports, and are signed in, it
                    records your laps and sends them to your account:
                </p>
                <ul>
                    <li>The sim, track, car, and session type, and when you drove;</li>
                    <li>The driver name set in the sim;</li>
                    <li>Lap and sector times, and whether the sim counted the lap;</li>
                    <li>
                        What the car did, many times a second: speed, pedals, steering, gear, position on the track,
                        forces, fuel, tyres, and brakes;
                    </li>
                    <li>The name of your PC and the version of Turn One Link, so you can see which computers are signed in.</li>
                </ul>
                <p>
                    It does not record your screen, microphone, or keyboard, and it does not read other applications.
                    Laps also stay in a folder on your PC until they have been sent. The phone screen works over your
                    own network and does not go through us. Turn One Link can send anonymous crash reports without
                    telemetry or account details; you can switch that off in its settings.
                </p>

                <h3>2.4 Information from Third Parties</h3>
                <ul>
                    <li>OAuth / social-login providers, where you choose to sign in via them;</li>
                    <li>Payment processors (transaction status, last-four card digits, billing country);</li>
                    <li>Analytics and anti-abuse providers acting as our processors.</li>
                </ul>

                <h3>2.5 Cookies & Similar Technologies</h3>
                <p>
                    We use cookies, local storage, and similar technologies for authentication, security,
                    functionality, and analytics. See &sect;10 below.
                </p>
            </>
        ),
    },
    {
        id: "legal-bases",
        title: "Legal Bases for Processing (GDPR / UK GDPR)",
        body: (
            <>
                <p>Where EU or UK data protection law applies, we rely on the following legal bases:</p>
                <ul>
                    <li>
                        <strong>Contract performance</strong> &mdash; to create your
                        account, provide the Service, process subscriptions, and support you;
                    </li>
                    <li>
                        <strong>Legitimate interests</strong> &mdash; to secure the
                        Service, prevent fraud and abuse, measure and improve performance, and communicate service
                        updates, balanced against your rights;
                    </li>
                    <li>
                        <strong>Consent</strong> &mdash; for non-essential cookies,
                        certain analytics, and any marketing communications, which you may withdraw at any time;
                    </li>
                    <li>
                        <strong>Legal obligation</strong> &mdash; to comply with tax,
                        accounting, regulatory, or law-enforcement requirements.
                    </li>
                </ul>
            </>
        ),
    },
    {
        id: "how-we-use",
        title: "How We Use Your Information",
        body: (
            <>
                <p>We use information for purposes including:</p>
                <ul>
                    <li>Operating, maintaining, securing, and improving the Service;</li>
                    <li>Authenticating users and managing accounts, subscriptions, and entitlements;</li>
                    <li>Processing payments and preventing fraudulent transactions;</li>
                    <li>Working out your laps: corners, gaps, charts, tips, and comparisons with other laps;</li>
                    <li>Calculating predictions outcomes, leaderboards, XP, and other gamification rewards;</li>
                    <li>Sending transactional messages (account, security, billing, service updates);</li>
                    <li>Responding to support requests and feedback;</li>
                    <li>Personalising content, recommendations, and notifications;</li>
                    <li>Measuring and analysing usage trends to develop new features;</li>
                    <li>Detecting, investigating, and preventing abuse, security incidents, and policy violations;</li>
                    <li>Complying with legal obligations and enforcing our Terms.</li>
                </ul>
            </>
        ),
    },
    {
        id: "sharing",
        title: "Sharing & Disclosure",
        body: (
            <>
                <p>We share personal information only as described below:</p>
                <ul>
                    <li>
                        <strong>Sub-processors</strong> we engage to provide the
                        Service on our behalf (hosting, databases, email delivery, payment processing, analytics,
                        anti-abuse, customer support), bound by written contracts and confidentiality;
                    </li>
                    <li>With your consent or at your explicit direction;</li>
                    <li>
                        In connection with a merger, acquisition, restructuring, financing, or sale of assets, subject
                        to standard confidentiality safeguards;
                    </li>
                    <li>
                        To comply with applicable law, legal process, or enforceable governmental request, or to
                        protect the rights, property, or safety of Turn One, our users, or the public;
                    </li>
                    <li>In aggregated or de-identified form that cannot reasonably be used to identify you.</li>
                </ul>
                <h3>What Other Drivers See</h3>
                <ul>
                    <li>
                        <strong>Your sessions are private</strong> unless you make one public. A public session can be
                        opened by other drivers;
                    </li>
                    <li>
                        <strong>Leaderboards</strong> show your username, car, and lap time for your best valid laps.
                        In Settings you can appear as an anonymous driver instead, or not at all;
                    </li>
                    <li>
                        <strong>Overlay links</strong> show your live driving to whoever has the link, until you revoke
                        it.
                    </li>
                </ul>
                <p data-note>
                    We do <strong>not</strong> sell your personal information, and we
                    do not share it for cross-context behavioural advertising.
                </p>
            </>
        ),
    },
    {
        id: "transfers",
        title: "International Data Transfers",
        body: (
            <p>
                Your information may be processed in countries other than your country of residence, including within
                the European Economic Area, the United Kingdom, and the United States. Where personal data is
                transferred outside the EEA or UK, we rely on appropriate safeguards such as the European Commission&apos;s
                Standard Contractual Clauses, the UK International Data Transfer Addendum, or adequacy decisions, and
                we apply supplementary measures where required.
            </p>
        ),
    },
    {
        id: "retention",
        title: "Data Retention",
        body: (
            <>
                <p>
                    We retain personal information only for as long as necessary for the purposes set out in this
                    Policy, including to provide the Service, comply with legal obligations, resolve disputes, and
                    enforce our agreements.
                </p>
                <ul>
                    <li>
                        Account data: kept while your account is active. After closure, deleted or anonymised within
                        90 days, unless longer retention is required by law (e.g. tax records, typically up to 10 years
                        under Romanian law);
                    </li>
                    <li>
                        Recorded laps: kept until you delete the session or close your account. Deleting a session
                        also deletes its raw telemetry;
                    </li>
                    <li>Logs and security data: typically retained for up to 12 months;</li>
                    <li>Backup copies: rotated out of cold storage on standard cycles, not exceeding 12 months;</li>
                    <li>
                        Payment and billing records: retained for the period required by applicable accounting and tax
                        law.
                    </li>
                </ul>
            </>
        ),
    },
    {
        id: "security",
        title: "Data Security",
        body: (
            <p>
                We implement industry-standard technical and organisational safeguards designed to protect personal
                information against unauthorised access, alteration, disclosure, loss, or destruction, including
                encryption in transit, access controls, and routine security review. However,{" "}
                <strong>no method of transmission or storage is perfectly secure</strong>,
                and we cannot guarantee absolute security. You are responsible for safeguarding your account
                credentials and for promptly notifying us of any suspected unauthorised access.
            </p>
        ),
    },
    {
        id: "rights",
        title: "Your Rights & Choices",
        body: (
            <>
                <h3>9.1 EU / UK Residents (GDPR / UK GDPR)</h3>
                <p>You have the right to:</p>
                <ul>
                    <li>Access the personal data we hold about you;</li>
                    <li>Rectify inaccurate or incomplete data;</li>
                    <li>Request erasure of your data (&ldquo;right to be forgotten&rdquo;);</li>
                    <li>Restrict or object to certain processing, including processing based on legitimate interests;</li>
                    <li>Receive your data in a portable, machine-readable format;</li>
                    <li>Withdraw consent at any time where processing is based on consent;</li>
                    <li>
                        Lodge a complaint with your local supervisory authority &mdash; in Romania, the National
                        Supervisory Authority for Personal Data Processing (ANSPDCP).
                    </li>
                </ul>

                <h3>9.2 California Residents (CCPA / CPRA)</h3>
                <p>If you are a California resident, you have the right to:</p>
                <ul>
                    <li>Know what personal information we collect, use, and disclose;</li>
                    <li>Request deletion or correction of your personal information;</li>
                    <li>Opt out of any &ldquo;sale&rdquo; or &ldquo;sharing&rdquo; of personal information &mdash; we do not engage in either;</li>
                    <li>Limit the use of sensitive personal information;</li>
                    <li>Non-discrimination for exercising any of these rights.</li>
                </ul>

                <h3>9.3 Other Jurisdictions</h3>
                <p>
                    If you are located elsewhere, you may have similar rights under your local law. To exercise any
                    right, please contact <ObfuscatedEmail user="contact" domain="t1f1.com" />. We may verify your
                    identity before responding and will respond within the timeframes required by applicable law.
                </p>
            </>
        ),
    },
    {
        id: "cookies",
        title: "Cookies & Tracking Technologies",
        body: (
            <>
                <p>We use the following categories of cookies and similar technologies:</p>
                <ul>
                    <li>
                        <strong>Strictly necessary</strong> &mdash; required for
                        authentication, security, and core functionality. Cannot be disabled;
                    </li>
                    <li>
                        <strong>Functional</strong> &mdash; remember preferences and
                        settings to personalise your experience;
                    </li>
                    <li>
                        <strong>Analytics</strong> &mdash; help us understand how the
                        Service is used, in aggregated form, so we can improve it.
                    </li>
                </ul>
                <p>
                    You can manage cookies in your browser settings or via any in-product cookie preferences we offer.
                    Disabling certain cookies may degrade or break parts of the Service.
                </p>
            </>
        ),
    },
    {
        id: "children",
        title: "Children's Privacy",
        body: (
            <p>
                The Service is not directed to children under 16, and we do not knowingly collect personal information
                from children under 16. If you believe we have collected information from a child under 16, please
                contact <ObfuscatedEmail user="contact" domain="t1f1.com" /> and we will delete it as soon as
                reasonably possible. Where parental consent is permitted as a legal basis under local law, we may
                process a minor&apos;s data only with verifiable parental consent.
            </p>
        ),
    },
    {
        id: "automated",
        title: "Automated Decision-Making",
        body: (
            <p>
                We do not make decisions about you based solely on automated processing that produce legal effects or
                similarly significantly affect you. We may use automated tools for fraud prevention, abuse detection,
                and content recommendations; in each case, material decisions involving you are reviewable by a human
                on request.
            </p>
        ),
    },
    {
        id: "changes",
        title: "Changes to This Policy",
        body: (
            <p>
                We may update this Privacy Policy from time to time. The updated version is indicated by an updated
                &ldquo;Last Updated&rdquo; date and takes effect when published. If changes are material, we will
                provide additional notice (e.g. by email or in-product banner). We encourage you to review this Policy
                periodically.
            </p>
        ),
    },
    {
        id: "contact",
        title: "Contact & Complaints",
        body: (
            <>
                <p>
                    For any questions, requests, or complaints regarding this Privacy Policy or our processing of your
                    personal information, contact us at:
                </p>
                <p>
                    <ObfuscatedEmail user="contact" domain="t1f1.com" />
                </p>
            </>
        ),
    },
]

export default function PrivacyPage() {
    return (
        <LegalPage
            title="Privacy Policy"
            intro={
                <>
                How Turn One collects, uses, and protects your information when you use our sim
                racing telemetry, F1 data, and prediction platform. Transparency is the default.
                </>
            }
            effective={EFFECTIVE_DATE}
            updated={LAST_UPDATED}
            version={VERSION}
            sections={sections}
        />
    )
}
