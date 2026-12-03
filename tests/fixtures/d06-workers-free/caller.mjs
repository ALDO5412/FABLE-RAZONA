export default {async fetch(r,e) {
  return e.TEST_D06.fetch(new Request("https://d06.internal/verify", r));
}};
