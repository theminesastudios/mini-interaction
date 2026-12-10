export default {
	fetch(request) {
		const url = new URL(request.url);
		url.hostname = "mini-interactions.theminesa.studio";
		url.protocol = "https:";
		return Response.redirect(url.toString(), 301);
	},
};
