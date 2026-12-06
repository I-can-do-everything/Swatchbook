import { pieces } from './pieces.generated';

/** Renders every piece on the server, so the build fails if one touches a browser API. */
export default function Page() {
  return (
    <main>
      {pieces.length === 0 ? <p>No pieces yet.</p> : null}
      {pieces.map(({ id, meta, component: Piece }) => (
        <section key={id} data-piece={id}>
          <Piece {...meta.example?.props}>{meta.example?.children || undefined}</Piece>
        </section>
      ))}
    </main>
  );
}
