// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';
import { TextEncoder } from 'util';

// React Router 7 builds a TextEncoder when it's imported (its server crypto
// helper, unused here), and Jest 27's jsdom has none (react-router-7, design
// decision 4). Browsers have it.
Object.assign(global, { TextEncoder });
