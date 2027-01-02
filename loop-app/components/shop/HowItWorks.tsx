import { TERMS } from '@/lib/shop/delivery';

export default function HowItWorks() {
  return (
    <section className="how" id="how">
      <div className="in">
        <h2>How it works</h2>
        <ol>
          <li><h3>You order</h3><p>Name, phone and address. No account and no card.</p></li>
          <li><h3>We confirm</h3><p>A person checks the order before it leaves the shop.</p></li>
          <li><h3>You pay on delivery</h3><p>In cash, for the exact total you saw when you ordered.</p></li>
        </ol>
        <p>A question first? <a href={`mailto:${TERMS.email}`}>Contact the shop</a>{TERMS.demo && ' (sample address, it receives no mail)'}</p>
      </div>
    </section>
  );
}
