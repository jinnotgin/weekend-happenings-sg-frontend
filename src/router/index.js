import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'

const router = createRouter({
	history: createWebHistory(import.meta.env.BASE_URL),
	// New page: start at the top. Back/forward: restore. Same page (filter query changes): stay put.
	scrollBehavior(to, from, savedPosition) {
		if (savedPosition) return savedPosition;
		if (to.path !== from.path) return { top: 0 };
		return false;
	},
	routes: [
		{
			path: '/',
			name: 'home',
			component: HomeView
		},
		{
			path: '/about',
			name: 'about',
			// route level code-splitting
			// this generates a separate chunk (About.[hash].js) for this route
			// which is lazy-loaded when the route is visited.
			component: () => import('../views/AboutView.vue')
		},
		{
			path: '/saved',
			name: 'saved',
			component: HomeView
		}
	]
})

export default router
