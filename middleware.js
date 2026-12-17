export const config = {
  matcher: '/blogs',
};

export default function middleware(request) {
  const url = new URL(request.url);

  if (url.searchParams.get('page') === '2') {
    url.search = '';
    return Response.redirect(url, 301);
  }
  // Any other /blogs request continues normally
}