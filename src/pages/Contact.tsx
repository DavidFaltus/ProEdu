import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { MapPin, Send, Clock, Instagram, ExternalLink, Loader2, CheckCircle2 } from 'lucide-react';
import { MailBlueIcon } from '../components/common/CustomIcon';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Card, CardContent } from '../components/ui/card';
import { useAuth } from '../context/AuthContext';
import { auth } from '../lib/firebase';
import { toast } from 'sonner';

export default function Contact() {
  const { user, profile } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot proti spamu
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  useEffect(() => {
    if (!user) return;
    if (!name && (profile?.name || user.displayName)) {
      setName(profile?.name || user.displayName || '');
    }
    if (!email && user.email) {
      setEmail(user.email);
    }
  }, [user, profile?.name]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedSubject = subject.trim();
    const trimmedMessage = message.trim();

    if (trimmedName.length < 2) {
      toast.error('Vyplňte prosím své jméno.');
      return;
    }
    if (!trimmedEmail) {
      toast.error('Zadejte prosím platný e-mail.');
      return;
    }
    if (trimmedSubject.length < 2) {
      toast.error('Vyplňte prosím předmět zprávy.');
      return;
    }
    if (trimmedMessage.length < 5) {
      toast.error('Zpráva musí mít alespoň 5 znaků.');
      return;
    }

    setIsSubmitting(true);
    setSubmittedSuccess(false);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }

      const response = await fetch('/api/contact', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          subject: trimmedSubject,
          message: trimmedMessage,
          website,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'Nepodařilo se odeslat zprávu. Zkuste to prosím znovu.');
      }

      toast.success(data.message || 'Zpráva byla úspěšně odeslána. Brzy se vám ozveme!');
      setSubmittedSuccess(true);
      setSubject('');
      setMessage('');
      if (!user) {
        setName('');
        setEmail('');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Nepodařilo se odeslat zprávu. Napište nám prosím na info@pro-edu.eu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 md:space-y-10">
      <section className="text-center space-y-4 sm:space-y-6 max-w-3xl mx-auto">
        <motion.h1
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-playful text-gray-700 tracking-tight"
        >
          Budeme v <span className="text-brand-orange">kontaktu</span>
        </motion.h1>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="text-base sm:text-xl text-gray-500 leading-relaxed"
        >
          Ozvěte se nám, rádi s vámi vše probereme — ať už jde o kurzy, aplikaci nebo bezplatnou online konzultaci.
          Jsme vám k dispozici každý všední den.
        </motion.p>
      </section>

      <div className="grid lg:grid-cols-2 gap-8 lg:gap-12 items-start">
        <motion.div
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.3 }}
          className="space-y-6"
        >
          <div className="grid sm:grid-cols-2 gap-6">
            <Card className="rounded-3xl border-none shadow-lg bg-white p-6 space-y-4">
              <div className="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center text-brand-blue">
                <MailBlueIcon size={26} />
              </div>
              <div className="space-y-1">
                <div className="text-xs font-bold text-gray-400 uppercase tracking-widest">E-mail</div>
                <a
                  href="mailto:info@pro-edu.eu"
                  className="text-lg font-bold text-gray-800 hover:text-brand-blue hover:underline break-all block"
                >
                  info@pro-edu.eu
                </a>
                <p className="text-xs text-gray-500 leading-relaxed">
                  Pro dotazy a rezervace bezplatných konzultací
                </p>
              </div>
            </Card>

            <Card className="rounded-3xl border-none shadow-lg bg-white p-6 space-y-4">
              <div className="w-12 h-12 bg-green-50 rounded-xl flex items-center justify-center text-green-600">
                <Clock size={24} />
              </div>
              <div className="space-y-1">
                <div className="text-xs font-bold text-gray-400 uppercase tracking-widest">Provozní doba</div>
                <div className="text-lg font-bold text-gray-800">Po – Pá: 8:00 – 17:00</div>
                <p className="text-xs text-gray-500 leading-relaxed">
                  O víkendech probíhá plánovaná online výuka.
                </p>
              </div>
            </Card>

            <Card className="rounded-3xl border-none shadow-lg bg-white p-6 space-y-4">
              <div className="w-12 h-12 bg-purple-50 rounded-xl flex items-center justify-center text-brand-purple">
                <MapPin size={24} />
              </div>
              <div className="space-y-1">
                <div className="text-xs font-bold text-gray-400 uppercase tracking-widest">Sídlo společnosti</div>
                <div className="text-base font-bold text-gray-800 leading-snug">ProEdu, s.r.o.</div>
                <div className="text-sm font-medium text-gray-700 leading-snug">
                  Uralská 689/7, Bubeneč
                  <br />
                  160 00 Praha 6
                </div>
                <p className="text-[11px] text-gray-500 pt-1">
                  IČO: 24466883 · OR: MS v Praze, C 441629
                </p>
              </div>
            </Card>

            <Card className="rounded-3xl border-none shadow-lg bg-white p-6 space-y-4">
              <div className="w-12 h-12 bg-pink-50 rounded-xl flex items-center justify-center text-[#E1306C]">
                <Instagram size={24} />
              </div>
              <div className="space-y-1">
                <div className="text-xs font-bold text-gray-400 uppercase tracking-widest">Instagram</div>
                <a
                  href="https://www.instagram.com/pro_edu.eu/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-lg font-bold text-gray-800 hover:text-[#E1306C] hover:underline"
                >
                  <span>@pro_edu.eu</span>
                  <ExternalLink size={14} />
                </a>
                <p className="text-xs text-gray-500 leading-relaxed">
                  Tipy k přijímačkám CERMAT, triky do matematiky i kvízy z češtiny.
                </p>
              </div>
            </Card>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.4 }}
        >
          <Card className="rounded-[2.5rem] sm:rounded-[3rem] border-none shadow-2xl bg-white overflow-hidden">
            <div className="h-4 bg-brand-orange" />
            <CardContent className="p-5 sm:p-8 md:p-10 space-y-6 sm:space-y-8">
              <div className="space-y-2">
                <h2 className="text-3xl font-sans font-bold text-gray-900">Napište nám</h2>
                <p className="text-gray-500">Vyplňte formulář a my se vám ozveme co nejdříve.</p>
              </div>

              {submittedSuccess && (
                <div
                  role="status"
                  className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-emerald-900 text-sm font-semibold flex items-center gap-2.5"
                >
                  <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                  <span>Děkujeme za zprávu! Brzy se vám ozveme na uvedený e-mail.</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Honeypot pole proti spam botům */}
                <div className="hidden" aria-hidden="true">
                  <label htmlFor="contact-website">Web</label>
                  <input
                    id="contact-website"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="name" className="font-bold text-gray-700 ml-1">Jméno</Label>
                    <Input
                      id="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Jan Novák"
                      maxLength={120}
                      className="rounded-2xl h-12 border-gray-100 bg-gray-50 focus:bg-white transition-all"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email" className="font-bold text-gray-700 ml-1">E-mail</Label>
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="jan@novak.cz"
                      maxLength={254}
                      className="rounded-2xl h-12 border-gray-100 bg-gray-50 focus:bg-white transition-all"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="subject" className="font-bold text-gray-700 ml-1">Předmět</Label>
                  <Input
                    id="subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Dotaz ke kurzu nebo bezplatné konzultaci"
                    maxLength={160}
                    className="rounded-2xl h-12 border-gray-100 bg-gray-50 focus:bg-white transition-all"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="message" className="font-bold text-gray-700 ml-1">Zpráva</Label>
                  <Textarea
                    id="message"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Jak vám můžeme pomoci?"
                    maxLength={4000}
                    className="rounded-2xl min-h-[150px] border-gray-100 bg-gray-50 focus:bg-white transition-all"
                    required
                  />
                </div>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full btn-orange h-14 rounded-2xl text-lg font-bold gap-2 cursor-pointer disabled:opacity-70"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={20} className="animate-spin" />
                      <span>Odesílám...</span>
                    </>
                  ) : (
                    <>
                      <span>Odeslat zprávu</span>
                      <Send size={20} />
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
