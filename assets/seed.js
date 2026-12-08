/* Example content for demo mode only. Edit or delete it in the app. */
window.KWC_SEED = {
  sops: [
    { id: 's1', title: 'Opening the studio', category: 'Front desk', pinned: true, video: '',
      steps: 'Unlock the front door and turn off the alarm\nTurn on lights, heaters or aircon and music\nCheck reformers and mats are clean and set up\nOpen Mindbody and check the day\'s class list\nCheck the inbox and missed calls\nSend the SOD message',
      notes: 'Example SOP. Replace with the real KWC steps.' },
    { id: 's2', title: 'Closing the studio', category: 'Front desk', pinned: false, video: '',
      steps: 'Wipe down equipment and reset springs\nEmpty bins and tidy the change rooms\nCheck tomorrow\'s first class in Mindbody\nTurn off heaters, lights and music\nSet the alarm and lock up\nSend the EOD message',
      notes: '' },
    { id: 's3', title: 'Adding a new client in Mindbody', category: 'Mindbody', pinned: false, video: '',
      steps: 'Go to Clients > Add new client\nEnter name, mobile and email\nAdd the referral source\nSell the intro offer or trial\nBook their first class\nSend the welcome SMS from Saved replies',
      notes: 'Always check for a duplicate profile first.' },
    { id: 's4', title: 'Following up a missed class', category: 'Client care', pinned: false, video: '',
      steps: 'Run the Mindbody no-show report for yesterday\nSend the "We missed you" reply to each client\nAdd a dated note on the client profile\nRebook them if they reply',
      notes: '' },
  ],
  kb: [
    { id: 'k1', title: 'About Kilmore Wellness Centre', category: 'Studio', pinned: true,
      body: 'Use this page for the basics every new team member needs.\n\n#### Address and hours\n- Address: add here\n- Hours: add here\n\n#### Who to ask\n- Studio manager: add here\n- Instructors: add here',
      tags: 'onboarding' },
    { id: 'k2', title: 'Class types and pricing', category: 'Sales', pinned: false,
      body: 'List each class type, length and who it suits.\n\n#### Intro offers\n- Add the current intro or trial offer here\n\n#### Memberships\n- Add membership options and prices here',
      tags: 'pricing, memberships' },
  ],
  replies: [
    { id: 'r1', name: 'Welcome new client (SMS)', channel: 'SMS',
      body: 'Hi {First name}, welcome to Kilmore Wellness Centre! You\'re booked in for {Class} on {Day} at {Time}. Please arrive 10 minutes early and bring grip socks. See you soon!' },
    { id: 'r2', name: 'We missed you (SMS)', channel: 'SMS',
      body: 'Hi {First name}, we missed you in class on {Day}! Hope everything is okay. Would you like me to book you into another session this week?' },
  ],
  accounts: [
    { id: 'a1', platform: 'Mindbody', url: 'https://clients.mindbodyonline.com', username: 'add login email', owner: 'Studio', status: 'To confirm', twofa: 'Ask the manager', notes: 'Example. The password is not stored here.' },
    { id: 'a2', platform: 'Google Workspace', url: 'https://mail.google.com', username: 'add login email', owner: 'Studio', status: 'To confirm', twofa: '', notes: '' },
  ],
  tasks: [],
  daylog: [],
};
