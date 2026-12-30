import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { FAQ_ITEMS } from '../config/infraxConfig';

export function FAQSection() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);

  const toggleItem = (id: string) => {
    setOpenId((current) => (current === id ? null : id));
  };

  return (
    <section id="faq" className="ix-section relative z-10 border-t ix-divider bg-[#080A08]">
      <div className="ix-container">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="ix-kicker">
              Information
            </p>
            <h2 className="ix-section-title mt-3">
              Frequently Asked Questions
            </h2>
            <p className="ix-description mt-4">
              Essential answers on participation, registration via Tally, competition guidelines,
              and Short Film public voting.
            </p>
          </div>

          <div className="divide-y ix-divider border-t border-b ix-divider lg:col-span-8">
            {FAQ_ITEMS.map((item) => {
              const isOpen = openId === item.id;
              return (
                <div key={item.id} className="bg-transparent">
                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    aria-expanded={isOpen}
                    aria-controls={`faq-panel-${item.id}`}
                    className="flex min-h-[60px] w-full items-center justify-between gap-6 py-5 text-left transition-colors hover:text-[#AEDD00]"
                  >
                    <span
                      className={`font-display text-base font-semibold sm:text-lg ${
                        isOpen ? 'text-[#AEDD00]' : 'text-[#F4F5F0]'
                      }`}
                    >
                      {item.question}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                        isOpen
                          ? 'border-[#AEDD00] bg-[#AEDD00] text-[#080A08]'
                          : 'border-[#F4F5F0]/14 bg-[#151715] text-[#F4F5F0]'
                      }`}
                    >
                      {isOpen ? <Minus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    </span>
                  </button>

                  {isOpen && (
                    <div
                      id={`faq-panel-${item.id}`}
                      className="pb-6 pr-12 text-sm leading-relaxed text-[#92978F] sm:text-base"
                    >
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
