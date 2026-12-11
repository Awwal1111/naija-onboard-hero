import { useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useNavigate, Link } from "react-router-dom";
import { ArrowLeft, ChevronDown, ChevronUp, Mail, MessageCircle, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface FAQItem {
  question: string;
  answer: string;
  category: string;
}

const SUPPORT_EMAIL = "support@naijalancers.name.ng";
const SUPPORT_WHATSAPP = "https://wa.me/2348167140857";

// Keep these answers in line with the app. Numbers below come from the live rules:
// signup bonus 50 NC, daily sign-in 5 NC x day (max 35), referral 50 NC each,
// digital product fee 5%, Premium 2,000 NC / month, SafePay release has no fee.
const faqData: FAQItem[] = [
  // Getting Started
  {
    category: "Getting Started",
    question: "What is NaijaLancers?",
    answer:
      "NaijaLancers is a freelance marketplace for Nigerian and African professionals and the clients who hire them. You can offer services, find jobs, sell digital products and courses, learn new skills and get paid safely with SafePay escrow."
  },
  {
    category: "Getting Started",
    question: "Is NaijaLancers only for people in Nigeria?",
    answer:
      "No. People in other countries can join, hire and work here. The deposit and withdrawal options you see depend on your country, so use only the options shown in your Wallet."
  },
  {
    category: "Getting Started",
    question: "How do I create an account?",
    answer:
      "Tap Sign Up and continue with Google, or use your name, email and a password. Your password needs a lowercase letter, a capital letter, a number and a symbol (like ! or @). Then finish your profile (photo, profession, location and a short bio) so clients can find you."
  },
  {
    category: "Getting Started",
    question: "Do I get a bonus for joining?",
    answer: "Yes. New accounts receive a 50 NC welcome bonus."
  },

  // Wallet & Payments
  {
    category: "Wallet & Payments",
    question: "What is NC (NaijaCoin)?",
    answer:
      "NC is the platform's internal currency. 1 NC = ₦1. Charges are always taken in NC. If you view prices in another currency, those figures are approximate, and your wallet is charged the exact NC amount shown."
  },
  {
    category: "Wallet & Payments",
    question: "How do I add money to my wallet?",
    answer:
      "Open Wallet, then Deposit, and choose from the options shown for your account. Depending on your country these can include bank transfer (Nigeria), card or bank through Mt Pelerin, and crypto (USDT). Not every option is available in every country. Never send money to an account or address that is not shown in the app."
  },
  {
    category: "Wallet & Payments",
    question: "Why does my naira deposit show USDT?",
    answer:
      "Naira bank deposits are processed through our payment partner, which converts your naira to USDT. After you enter the amount, the next screen shows the converted figure and the bank details to pay. Your NC is credited once the payment arrives. If you do not pay, the deposit expires after 24 hours and nothing is charged."
  },
  {
    category: "Wallet & Payments",
    question: "My deposit has not arrived. What should I do?",
    answer:
      "Wait a few minutes, then refresh your wallet. If it is still missing, contact support with the transaction reference, the amount and the time you paid. Do not pay again until support has checked."
  },
  {
    category: "Wallet & Payments",
    question: "How do I withdraw money?",
    answer:
      "Open Wallet, then Withdraw, and pick an option shown for your account. In Nigeria, the Quidax option lets you sell USDT and cash out to a Nigerian bank. Quidax shows its quote, fees and bank payout details before you confirm, and opening it does not deduct your NC. You can also withdraw with crypto, and with Mt Pelerin where it is available in your country."
  },
  {
    category: "Wallet & Payments",
    question: "Are there any fees?",
    answer:
      "Joining, browsing and SafePay releases are free. Selling a digital product has a 5% platform fee. Premium costs 2,000 NC per month. Payment providers can charge their own conversion or network fees on deposits and withdrawals, so check the amounts shown before you confirm."
  },

  // SafePay & Disputes
  {
    category: "SafePay & Disputes",
    question: "What is SafePay?",
    answer:
      "SafePay is our escrow. The buyer's NC is locked when they propose a SafePay. The seller accepts, does the work and marks it complete, and the buyer then releases the money. The seller receives the full amount with no release fee. This protects both sides."
  },
  {
    category: "SafePay & Disputes",
    question: "How do I use SafePay?",
    answer:
      "In a chat, the buyer proposes a SafePay with the agreed amount. The amount is taken from your withdrawable NC balance and locked. When the seller accepts and delivers, check the work and release the payment. While the offer is still waiting for the seller, the buyer can cancel it and get the NC back."
  },
  {
    category: "SafePay & Disputes",
    question: "Can I send SafePay to more than one person at once?",
    answer:
      "Yes. Each SafePay is locked and tracked separately, but the total of your open offers cannot be more than your withdrawable balance. Cancelling one only returns that offer's amount."
  },
  {
    category: "SafePay & Disputes",
    question: "What if the work is not delivered or I am not satisfied?",
    answer:
      "First ask the seller to fix it. If you cannot agree, raise a dispute from the transaction before you release the money. Our admin team reviews both sides and either releases the funds to the seller or refunds the buyer. Do not release payment if the work is not what you agreed."
  },
  {
    category: "SafePay & Disputes",
    question: "Can a completed crypto withdrawal be reversed?",
    answer:
      "No. Crypto transfers cannot be reversed once they are confirmed on the network. Check the address and the network carefully before you confirm a withdrawal."
  },

  // Earning Money
  {
    category: "Earning Money",
    question: "How can I earn money on NaijaLancers?",
    answer:
      "You can offer services (gigs), apply for jobs, sell digital products and courses, complete tasks and referral tasks, and use the rewards and games in the Earn section. Earnings depend on finding work and completing eligible activities. Income is not guaranteed."
  },
  {
    category: "Earning Money",
    question: "How does the referral program work?",
    answer:
      "Share your referral code. When your friend signs up with it and completes their profile, you both earn 50 NC. Referral tasks in the Earn section can pay bigger rewards."
  },
  {
    category: "Earning Money",
    question: "How does the daily sign-in bonus work?",
    answer:
      "Claim your bonus each day in Earn or Rewards. It starts at 5 NC and goes up by 5 NC each day in a row, reaching 35 NC on day 7. The streak then starts again."
  },

  // Jobs & Services
  {
    category: "Jobs & Services",
    question: "How do I hire a freelancer?",
    answer:
      "Browse experts or services, read their profile and reviews, and message them. Agree the work and price in the chat, then pay with SafePay so your money is protected until you are happy. You can also post a job and let freelancers come to you."
  },
  {
    category: "Jobs & Services",
    question: "How do I post a job?",
    answer:
      "Tap Post Job, then add the title, description, budget and requirements. Interested freelancers will contact you through messages."
  },
  {
    category: "Jobs & Services",
    question: "How do I sell my services?",
    answer:
      "Go to Post a Gig, describe what you offer, add packages and prices, and publish. Keep your profile complete, add portfolio work and reply quickly to messages. These help you get hired."
  },
  {
    category: "Jobs & Services",
    question: "How do I become a verified expert?",
    answer:
      "Open Expert Application, fill in your details and add work samples and portfolio links. Our admin team reviews applications. Verified experts get a badge on their profile."
  },
  {
    category: "Jobs & Services",
    question: "Can I sell digital products or courses?",
    answer:
      "Yes. Upload ebooks, templates, graphics or other digital files, set your price and earn NC on each sale. The platform keeps a 5% fee on digital product sales. You can also create a course with lessons and materials."
  },

  // Premium
  {
    category: "Premium",
    question: "What does Premium include and what does it cost?",
    answer:
      "Premium costs 2,000 NC a month. You can pay for 1, 3 or 6 months from your NC balance. It includes SMS and email alerts for new messages, a WhatsApp button and a Google Meet link on your profile, a Premium badge, profile and portfolio videos, and unlimited posting. Free accounts can publish 2 posts every 24 hours."
  },

  // Account & Security
  {
    category: "Account & Security",
    question: "How do I secure my account?",
    answer:
      "Set a transaction PIN in Settings for wallet actions, and turn on two-factor authentication in Settings. Never share your PIN, password or verification codes with anyone, including people who say they work for NaijaLancers."
  },
  {
    category: "Account & Security",
    question: "What if I forget my password?",
    answer:
      "Tap Forgot Password on the login page, enter your email and follow the link we send you. Check your spam folder if it does not arrive."
  },
  {
    category: "Account & Security",
    question: "How do I block someone?",
    answer:
      "Open the chat with the person, tap their profile and choose Block User. They will no longer be able to message you."
  },
  {
    category: "Account & Security",
    question: "How do I delete my account?",
    answer:
      "Go to the Account Deletion page (link in the footer and Help Center) and follow the steps. Withdraw or spend your NC first. Deletion cannot be undone."
  },

  // Community & Support
  {
    category: "Community & Support",
    question: "How do I connect with other professionals?",
    answer:
      "Browse profiles, send connection requests and message people from their profile. Your connections appear under Connections."
  },
  {
    category: "Community & Support",
    question: "How do I contact support?",
    answer:
      `Open the Help Center from your profile menu to send a support ticket, or email ${SUPPORT_EMAIL}. You can also message us on WhatsApp. For payment issues, include the transaction reference, the amount and the date.`
  }
];

const categories = Array.from(new Set(faqData.map(item => item.category)));

export default function FAQ() {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [query, setQuery] = useState("");

  const toggleItem = (question: string) => {
    const next = new Set(expanded);
    if (next.has(question)) next.delete(question);
    else next.add(question);
    setExpanded(next);
  };

  const filteredFAQs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return faqData.filter(
      item =>
        (selectedCategory === "all" || item.category === selectedCategory) &&
        (!q || item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q))
    );
  }, [selectedCategory, query]);

  const structuredData = useMemo(
    () =>
      JSON.stringify({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqData.map(item => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer }
        }))
      }).replace(/</g, "\\u003c"),
    []
  );

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>NaijaLancers FAQ: SafePay, NC, deposits, withdrawals and more</title>
        <meta
          name="description"
          content="Answers about NaijaLancers: how SafePay escrow works, NC, deposits and withdrawals, fees, Premium, referrals, hiring and getting paid."
        />
        <script type="application/ld+json">{structuredData}</script>
      </Helmet>
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <div className="mb-6">
          <Button onClick={() => navigate(-1)} variant="ghost" size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
        </div>

        <div className="mb-6">
          <h1 className="text-4xl font-bold mb-3">Frequently Asked Questions</h1>
          <p className="text-muted-foreground text-lg">
            Everything you need to know about NaijaLancers
          </p>
        </div>

        <div className="relative mb-4">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search questions, like SafePay, withdraw or Premium"
            className="pl-9"
            aria-label="Search the FAQ"
          />
        </div>

        <div className="mb-6 flex flex-wrap gap-2">
          <Button
            variant={selectedCategory === "all" ? "default" : "outline"}
            onClick={() => setSelectedCategory("all")}
            size="sm"
          >
            All
          </Button>
          {categories.map(category => (
            <Button
              key={category}
              variant={selectedCategory === category ? "default" : "outline"}
              onClick={() => setSelectedCategory(category)}
              size="sm"
            >
              {category}
            </Button>
          ))}
        </div>

        <div className="space-y-3">
          {filteredFAQs.length === 0 && (
            <p className="text-muted-foreground text-center py-8">
              No answers match your search. Try another word, or contact support below.
            </p>
          )}
          {filteredFAQs.map(item => {
            const open = expanded.has(item.question);
            return (
              <Card key={item.question} className="overflow-hidden">
                <button
                  onClick={() => toggleItem(item.question)}
                  aria-expanded={open}
                  className="w-full text-left p-4 hover:bg-accent/50 transition-colors flex items-start justify-between gap-4"
                >
                  <div className="flex-1">
                    <div className="text-xs text-primary font-medium mb-1">{item.category}</div>
                    <h3 className="font-semibold text-lg">{item.question}</h3>
                  </div>
                  {open ? (
                    <ChevronUp className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-1" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-1" />
                  )}
                </button>
                {open && <div className="px-4 pb-4 text-muted-foreground">{item.answer}</div>}
              </Card>
            );
          })}
        </div>

        <Card className="mt-8 p-6 bg-primary/5">
          <h3 className="font-semibold text-lg mb-2">Still have questions?</h3>
          <p className="text-muted-foreground mb-4">
            Send a ticket from the Help Center, email us, or message us on WhatsApp. For payment issues, include the
            transaction reference and the date.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => navigate("/help")}>Open Help Center</Button>
            <Button variant="outline" asChild>
              <a href={`mailto:${SUPPORT_EMAIL}`}>
                <Mail className="w-4 h-4 mr-2" />
                Email support
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={SUPPORT_WHATSAPP} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="w-4 h-4 mr-2" />
                WhatsApp
              </a>
            </Button>
          </div>
        </Card>
        <nav aria-label="Explore NaijaLancers" className="mt-6 text-sm flex flex-wrap gap-x-5 gap-y-2">
          <Link to="/p/gigs" className="text-primary hover:underline">Browse freelance services</Link>
          <Link to="/p/experts" className="text-primary hover:underline">Find Nigerian freelance experts</Link>
          <Link to="/p/jobs" className="text-primary hover:underline">Explore freelance jobs</Link>
          <Link to="/blog" className="text-primary hover:underline">Read freelance guides</Link>
        </nav>
      </div>
    </div>
  );
}
