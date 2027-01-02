/** A white card with a title. */
export const Box = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <section className="box pan stack"><h2>{name}</h2>{children}</section>
);

/** A failed read, shown where the card would be. */
export const Bad = ({ message }: { message: string }) => <p className="field-error" role="alert">{message}</p>;
