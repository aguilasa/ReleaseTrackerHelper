import { href } from "../router";

export default function NotFoundPage() {
  return (
    <>
      <h1>Page not found</h1>
      <p>This address does not match any page of the release tracker.</p>
      <p>
        <a href={href.search()}>Back to search</a>
      </p>
    </>
  );
}
