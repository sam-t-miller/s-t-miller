import { mount } from 'svelte';
import Blogs from './Blogs.svelte';
import './blogs.css';

mount(Blogs, { target: document.getElementById('app')! });
